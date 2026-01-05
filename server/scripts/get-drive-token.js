/**
 * Script to generate Google Drive OAuth tokens
 * Run: node scripts/get-drive-token.js
 */
import { google } from 'googleapis';
import http from 'http';
import url from 'url';
import fs from 'fs';
import path from 'path';
import open from 'open';

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];
const TOKEN_PATH = path.join(process.cwd(), 'oauth', 'drive-tokens.json');

async function getAccessToken() {
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
        console.error('Error: GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET must be set in .env');
        process.exit(1);
    }

    const redirectUri = 'http://localhost:3333/oauth2callback';
    const oAuth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);

    const authUrl = oAuth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: SCOPES,
        prompt: 'consent' // Force consent to always get refresh_token
    });

    console.log('\n🔐 Opening browser for Google authorization...\n');
    console.log('If browser does not open, visit this URL manually:');
    console.log(authUrl);
    console.log('\n');

    return new Promise((resolve, reject) => {
        const server = http.createServer(async (req, res) => {
            try {
                const queryParams = url.parse(req.url, true).query;

                if (queryParams.code) {
                    res.writeHead(200, { 'Content-Type': 'text/html' });
                    res.end('<h1>✅ Authorization successful!</h1><p>You can close this window.</p>');

                    server.close();

                    const { tokens } = await oAuth2Client.getToken(queryParams.code);

                    // Ensure oauth directory exists
                    const oauthDir = path.dirname(TOKEN_PATH);
                    if (!fs.existsSync(oauthDir)) {
                        fs.mkdirSync(oauthDir, { recursive: true });
                    }

                    fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));

                    console.log('✅ Tokens saved to:', TOKEN_PATH);
                    console.log('\n📋 Copy this JSON to Render GOOGLE_DRIVE_OAUTH_TOKENS env var:\n');
                    console.log(JSON.stringify(tokens));
                    console.log('\n');

                    resolve(tokens);
                } else if (queryParams.error) {
                    res.writeHead(400, { 'Content-Type': 'text/html' });
                    res.end(`<h1>❌ Error: ${queryParams.error}</h1>`);
                    server.close();
                    reject(new Error(queryParams.error));
                }
            } catch (err) {
                res.writeHead(500, { 'Content-Type': 'text/html' });
                res.end(`<h1>❌ Error: ${err.message}</h1>`);
                server.close();
                reject(err);
            }
        });

        server.listen(3333, () => {
            console.log('🌐 Waiting for authorization on http://localhost:3333/oauth2callback\n');
            open(authUrl).catch(() => {
                console.log('Could not open browser automatically. Please open the URL above manually.');
            });
        });
    });
}

// Load .env file
import dotenv from 'dotenv';
dotenv.config();

getAccessToken()
    .then(() => {
        console.log('✅ Done! Update your Render environment variable with the new tokens.');
        process.exit(0);
    })
    .catch(err => {
        console.error('❌ Failed:', err.message);
        process.exit(1);
    });
