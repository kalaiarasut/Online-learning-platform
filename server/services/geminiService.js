import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

// Initialize Gemini client
const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

const MODEL_NAME = process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite';

/**
 * Helper to retry operations with exponential backoff
 * Fails fast if wait time is too long to trigger OpenAI fallback
 * @param {Function} operation - Async operation to retry
 * @param {number} retries - Number of retries (reduced to prefer fallback)
 * @param {number} delay - Initial delay in ms
 */
async function retryOperation(operation, retries = 1, delay = 1000) {
  try {
    return await operation();
  } catch (error) {
    if (retries <= 0) throw error;

    // Check if it's a rate limit error (429) or server error (503)
    const isRateLimit = error.message.includes('429') || error.message.includes('quota');
    const isServerOverload = error.message.includes('503');

    if (isRateLimit || isServerOverload) {
      // Extract retry delay from error message: "Please retry in 43.310774109s"
      const match = error.message.match(/retry in (\d+(\.\d+)?)s/i);
      if (match) {
        const waitSeconds = parseFloat(match[1]);
        if (waitSeconds > 5) {
          console.log(`[Gemini] Wait time ${waitSeconds}s too long. Triggering OpenAI fallback.`);
          throw error; // Fail fast to allow OpenAI fallback
        }
      }

      console.log(`[Gemini] Rate limit. Retrying in ${delay}ms... (${retries} left)`);
      await new Promise(resolve => setTimeout(resolve, delay));
      return retryOperation(operation, retries - 1, delay * 2);
    }

    throw error;
  }
}

/**
 * Check if Gemini is configured
 */
export function isGeminiConfigured() {
  return !!process.env.GEMINI_API_KEY;
}

/**
 * Convert OpenAI-style messages to Gemini format
 * Gemini uses 'user' and 'model' roles, while OpenAI uses 'user', 'assistant', 'system'
 * Also truncates content to stay within free tier token limits
 */
function convertMessagesToGeminiFormat(messages, systemPrompt) {
  const geminiMessages = [];
  const MAX_CONTENT_LENGTH = 8000; // ~2000 tokens per message
  const MAX_TOTAL_LENGTH = 24000; // ~6000 tokens total context
  let totalLength = 0;

  for (const msg of messages) {
    if (msg.role === 'system') continue; // Handle system separately

    let content = msg.content || '';

    // Truncate individual message if too long
    if (content.length > MAX_CONTENT_LENGTH) {
      content = content.slice(0, MAX_CONTENT_LENGTH) + '... [truncated]';
    }

    // Stop adding messages if we've exceeded total context
    if (totalLength + content.length > MAX_TOTAL_LENGTH) {
      console.log('[Gemini] Context truncated to stay within token limits');
      break;
    }

    totalLength += content.length;

    geminiMessages.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: content }]
    });
  }

  return geminiMessages;
}

/**
 * Chat with Gemini AI
 * @param {Array} messages - Array of {role, content} messages
 * @param {string} systemPrompt - System instruction for the model
 * @returns {Promise<{reply: string, usage: object|null}>}
 */
export async function chatWithGemini(messages, systemPrompt) {
  if (!genAI) {
    throw new Error('GEMINI_API_KEY not configured');
  }

  const model = genAI.getGenerativeModel({
    model: MODEL_NAME,
    systemInstruction: systemPrompt
  });

  // Convert messages to Gemini format
  const geminiMessages = convertMessagesToGeminiFormat(messages, systemPrompt);

  // Gemini requires history to start with 'user' role
  // If we only have one message or history would start with 'model', use generateContent instead
  if (geminiMessages.length === 0) {
    throw new Error('No messages provided');
  }

  if (geminiMessages.length === 1) {
    // Single message - use direct generation, no history needed
    const result = await model.generateContent({
      contents: geminiMessages,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 500,
      },
    });
    const response = await result.response;
    return {
      reply: response.text(),
      usage: response.usageMetadata || null
    };
  }

  // Multiple messages - build history ensuring it starts with 'user'
  let history = geminiMessages.slice(0, -1);
  const lastMessage = geminiMessages[geminiMessages.length - 1];

  // Ensure history starts with 'user' message - trim any leading 'model' messages
  while (history.length > 0 && history[0].role === 'model') {
    history = history.slice(1);
  }

  // If history is empty or would be invalid, just send the last message directly
  if (history.length === 0) {
    const result = await retryOperation(() => model.generateContent({
      contents: [lastMessage],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 500,
      },
    }));
    const response = await result.response;
    return {
      reply: response.text(),
      usage: response.usageMetadata || null
    };
  }

  const chat = model.startChat({
    history,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 500,
    },
  });

  const result = await retryOperation(() => chat.sendMessage(lastMessage.parts[0].text));
  const response = await result.response;
  const reply = response.text();

  return {
    reply,
    usage: response.usageMetadata || null
  };
}


/**
 * Generate structured content (for quizzes, etc.)
 * @param {string} prompt - The prompt to generate content from
 * @param {string} systemPrompt - System instruction
 * @param {object} options - Generation options
 * @returns {Promise<string>} Raw text response
 */
export async function generateContent(prompt, systemPrompt, options = {}) {
  if (!genAI) {
    throw new Error('GEMINI_API_KEY not configured');
  }

  const model = genAI.getGenerativeModel({
    model: MODEL_NAME,
    systemInstruction: systemPrompt
  });

  const generationConfig = {
    temperature: options.temperature || 0.6,
    maxOutputTokens: options.maxTokens || 1200,
  };

  const result = await retryOperation(() => model.generateContent({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig,
  }));

  const response = await result.response;
  return response.text();
}

export default { isGeminiConfigured, chatWithGemini, generateContent };
