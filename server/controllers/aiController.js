import dotenv from 'dotenv';
import { isGeminiConfigured, chatWithGemini, generateContent } from '../services/geminiService.js';

dotenv.config();

// AI chat controller supporting both Gemini (default) and OpenAI (fallback).
// Uses Gemini API if GEMINI_API_KEY is configured, otherwise falls back to OpenAI.
// Expects JSON: { messages: [{ role: 'user', content: 'question' }, ...] }
// Returns: { success: true, data: { reply, usage, provider } }

// System prompts
const CHAT_SYSTEM_PROMPT = 'You are LearnMate AI Tutor. Provide concise, accurate answers to student questions about the lesson topic. If unsure, encourage reviewing course material. Keep answers under 220 words and use markdown for lists or code.';
const QUIZ_SYSTEM_PROMPT = 'You are an educational content generator. Produce high-quality multiple-choice quiz questions (4 options) focusing on conceptual understanding, one correct answer only. Adapt question complexity to requested difficulty.';
const VARIANT_SYSTEM_PROMPT = 'You are an educational MCQ refiner. You generate ONE multiple-choice question (4 options, exactly one correct) based on guidance.';

// ============ Chat with AI ============
export const chatWithAI = async (req, res) => {
  try {
    const { messages } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ success: false, message: 'messages array required' });
    }

    // Try Gemini first (default)
    if (isGeminiConfigured()) {
      try {
        const result = await chatWithGemini(messages, CHAT_SYSTEM_PROMPT);
        console.log('[AI Chat] ✅ Success using GEMINI');
        return res.status(200).json({
          success: true,
          data: {
            reply: result.reply,
            usage: result.usage,
            provider: 'gemini'
          }
        });
      } catch (geminiError) {
        console.error('[AI Chat] Gemini error:', geminiError.message);
        // Fall through to OpenAI if Gemini fails
      }
    }

    // Fallback to OpenAI
    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({
        success: false,
        message: 'No AI provider configured. Please set GEMINI_API_KEY or OPENAI_API_KEY.'
      });
    }

    // OpenAI fallback implementation
    const systemMessage = { role: 'system', content: CHAT_SYSTEM_PROMPT };
    const payload = {
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [systemMessage, ...messages].slice(-20),
      temperature: 0.7,
      max_tokens: 500
    };

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const errText = await response.text();
      let errorMessage = 'OpenAI API error';
      if (response.status === 429) errorMessage = 'Rate limit exceeded. Please wait and try again.';
      else if (response.status === 401) errorMessage = 'Invalid API key.';
      else if (response.status === 403) errorMessage = 'API access denied.';
      else if (response.status === 500) errorMessage = 'Server error. Please try again later.';

      console.error(`[AI Chat] OpenAI error ${response.status}:`, errText.slice(0, 300));
      return res.status(response.status).json({
        success: false,
        message: errorMessage,
        detail: errText.slice(0, 400),
        statusCode: response.status
      });
    }

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content || 'Sorry, I could not generate a response.';

    console.log('[AI Chat] ✅ Success using OPENAI (fallback)');
    return res.status(200).json({
      success: true,
      data: {
        reply,
        usage: data.usage || null,
        provider: 'openai'
      }
    });
  } catch (error) {
    console.error('AI chat error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ============ Generate Quiz Questions ============
export const generateQuizQuestions = async (req, res) => {
  try {
    const { topic, lessonContent, count = 10, difficulty = 'medium' } = req.body || {};

    if (!topic && !lessonContent) {
      return res.status(400).json({ success: false, message: 'topic or lessonContent required' });
    }

    const capped = Math.min(Math.max(parseInt(count, 10) || 10, 1), 25);
    const diff = String(difficulty).toLowerCase();
    const difficultyDescriptor = diff === 'easy'
      ? 'Entry-level, foundational, recall-focused'
      : diff === 'hard'
        ? 'Advanced, multi-step reasoning, application-level'
        : 'Moderate difficulty, conceptual understanding';

    const userPrompt = `Generate ${capped} multiple-choice questions for the topic/course: "${topic || 'N/A'}".
Difficulty requested: ${diff} (${difficultyDescriptor}).
For each question: ensure exactly 4 plausible options (A-D). Avoid trivial rephrasing duplicates. Make distractors pedagogically meaningful.
Lesson/context content (may include markdown):
---
${(lessonContent || '').slice(0, 5000)}
---
Return STRICT valid JSON with schema: {"questions":[{"question":"text","options":["A","B","C","D"],"answer":0,"explanation":"short reasoning"}]}. Do not include markdown backticks or any text outside JSON.`;

    let raw = '';
    let provider = 'gemini';

    // Try Gemini first
    if (isGeminiConfigured()) {
      try {
        // increased tokens to prevent truncation (5000 chars ~ 1250 tokens, so 1200 was tight)
        raw = await generateContent(userPrompt, QUIZ_SYSTEM_PROMPT, { temperature: 0.6, maxTokens: 4000 });
        console.log(`[AI Quiz] ✅ Success using GEMINI (difficulty: ${diff})`);
      } catch (geminiError) {
        console.error('[AI Quiz] Gemini error:', geminiError.message);
        raw = '';
      }
    }

    // Fallback to OpenAI if Gemini failed or not configured
    if (!raw) {
      if (!process.env.OPENAI_API_KEY) {
        return res.status(500).json({
          success: false,
          message: 'No AI provider configured. Please set GEMINI_API_KEY or OPENAI_API_KEY.'
        });
      }

      provider = 'openai';
      const payload = {
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: QUIZ_SYSTEM_PROMPT },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.6,
        max_tokens: 1200
      };

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errText = await response.text();
        return res.status(response.status).json({
          success: false,
          message: 'OpenAI API error',
          detail: errText.slice(0, 400)
        });
      }

      const data = await response.json();
      raw = data.choices?.[0]?.message?.content || '';
      console.log(`[AI Quiz] ✅ Success using OPENAI (fallback, difficulty: ${diff})`);
    }

    // Parse the response - Gemini often wraps JSON in markdown code blocks
    let parsed = { questions: [] };

    // First, try standard cleanup
    let cleanedRaw = raw.trim();
    // Remove markdown code blocks
    cleanedRaw = cleanedRaw.replace(/```json/g, '').replace(/```/g, '').trim();

    try {
      parsed = JSON.parse(cleanedRaw);
    } catch (e1) {
      console.log('[AI Quiz] Direct parse failed, trying regex extraction...');
      // Try to find the JSON object or array in the text
      try {
        // Look for { "questions": ... } pattern first
        const objectMatch = cleanedRaw.match(/\{[\s\S]*"questions"[\s\S]*\}/);
        if (objectMatch) {
          parsed = JSON.parse(objectMatch[0]);
        } else {
          throw new Error('No JSON object found');
        }
      } catch (e2) {
        console.error('[AI Quiz] Regex extraction failed:', e2.message);
        console.log('[AI Quiz] DEBUG - Failed response preview:', cleanedRaw.slice(0, 500));
      }
    }

    if (!Array.isArray(parsed.questions)) parsed.questions = [];

    // Normalize questions
    const questions = parsed.questions.slice(0, capped).map((q, i) => ({
      id: `ai-${Date.now()}-${i}`,
      question: String(q.question || '').trim().slice(0, 300),
      options: Array.isArray(q.options) ? q.options.slice(0, 4).map(o => String(o).trim().slice(0, 120)) : [],
      correctAnswer: (typeof q.answer === 'number' && q.answer >= 0 && q.answer < 4) ? q.answer : 0,
      marks: 1,
      explanation: q.explanation ? String(q.explanation).trim().slice(0, 400) : ''
    })).filter(q => q.question && q.options.length === 4);

    return res.status(200).json({
      success: true,
      data: { questions, difficulty: diff, provider }
    });
  } catch (error) {
    console.error('AI generate quiz error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

// ============ Generate Quiz Variant ============
export const generateQuizVariant = async (req, res) => {
  try {
    const { baseQuestion, mode = 'regenerate', difficulty = 'medium' } = req.body || {};

    if (!baseQuestion || !baseQuestion.question) {
      return res.status(400).json({ success: false, message: 'baseQuestion with question text required' });
    }

    const diff = String(difficulty).toLowerCase();
    const variantInstruction = mode === 'more_like_this'
      ? 'Create a new different question that assesses the SAME underlying concept/skill but with a different scenario or framing.'
      : 'Regenerate an improved alternative to the provided question (may adjust focus slightly but keep core concept).';

    const userPrompt = `Original question: ${baseQuestion.question}
Options: ${(baseQuestion.options || []).join(' | ')}
Difficulty: ${diff}.
Task: ${variantInstruction}
Return STRICT JSON: {"question":"text","options":["A","B","C","D"],"answer":0,"explanation":"short reasoning"}`;

    let raw = '';
    let provider = 'gemini';
    const temperature = mode === 'more_like_this' ? 0.9 : 0.65;

    // Try Gemini first
    if (isGeminiConfigured()) {
      try {
        raw = await generateContent(userPrompt, VARIANT_SYSTEM_PROMPT, { temperature, maxTokens: 400 });
      } catch (geminiError) {
        console.error('[AI Variant] Gemini error:', geminiError.message);
        raw = '';
      }
    }

    // Fallback to OpenAI
    if (!raw) {
      if (!process.env.OPENAI_API_KEY) {
        return res.status(500).json({
          success: false,
          message: 'No AI provider configured. Please set GEMINI_API_KEY or OPENAI_API_KEY.'
        });
      }

      provider = 'openai';
      const payload = {
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: VARIANT_SYSTEM_PROMPT },
          { role: 'user', content: userPrompt }
        ],
        temperature,
        max_tokens: 400
      };

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errText = await response.text();
        return res.status(response.status).json({
          success: false,
          message: 'OpenAI API error',
          detail: errText.slice(0, 400)
        });
      }

      const data = await response.json();
      raw = data.choices?.[0]?.message?.content || '';
    }

    // Parse the response
    let parsed = {};
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        try { parsed = JSON.parse(match[0]); } catch (_ignore) { }
      }
    }

    const q = {
      id: `ai-var-${Date.now()}`,
      question: String(parsed.question || '').trim().slice(0, 300),
      options: Array.isArray(parsed.options) ? parsed.options.slice(0, 4).map(o => String(o).trim().slice(0, 120)) : [],
      correctAnswer: (typeof parsed.answer === 'number' && parsed.answer >= 0 && parsed.answer < 4) ? parsed.answer : 0,
      marks: 1,
      explanation: parsed.explanation ? String(parsed.explanation).trim().slice(0, 400) : ''
    };

    if (!q.question || q.options.length !== 4) {
      return res.status(422).json({ success: false, message: 'Failed to parse a valid question variant' });
    }

    return res.status(200).json({
      success: true,
      data: { question: q, mode, difficulty: diff, provider }
    });
  } catch (error) {
    console.error('AI generate variant error:', error);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

export default { chatWithAI, generateQuizQuestions, generateQuizVariant };
