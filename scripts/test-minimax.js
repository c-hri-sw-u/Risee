const https = require('https');

// Parse command line arguments
const args = process.argv.slice(2);
const apiKey = args[0] || process.env.MINIMAX_API_KEY;
let groupId = process.env.MINIMAX_GROUP_ID || '';
let model = 'MiniMax-M2.1'; // Default to match user's plan

// Simple argument parsing
for (let i = 1; i < args.length; i++) {
    if (args[i] === '--model' || args[i] === '-m') {
        model = args[i + 1];
        i++;
    } else if (!args[i].startsWith('-') && !groupId) {
        // Assume second non-flag argument is groupId if not already set
        groupId = args[i];
    }
}

if (!apiKey) {
    console.error('Error: Please provide your Minimax API Key.');
    console.error('Usage: node scripts/test-minimax.js <YOUR_API_KEY> [GROUP_ID] [--model <MODEL_NAME>]');
    process.exit(1);
}

// OpenAI Compatible Endpoint configuration
const hostname = 'api.minimax.chat';
let path = '/v1/chat/completions';
if (groupId) {
    path += `?GroupId=${groupId}`;
}

const postData = JSON.stringify({
    model: model,
    messages: [
        {
            role: 'user',
            content: 'Hello, is this API working?'
        }
    ],
    stream: false,
    max_tokens: 100,
    temperature: 0.7
});

const options = {
    hostname: hostname,
    path: path,
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
    }
};

console.log(`Testing Minimax API (OpenAI Compatible) with model: ${model}...`);
console.log(`Endpoint: https://${hostname}${path}`);

const req = https.request(options, (res) => {
    let data = '';

    console.log(`Status Code: ${res.statusCode}`);

    res.on('data', (chunk) => {
        data += chunk;
    });

    res.on('end', () => {
        try {
            const parsedData = JSON.parse(data);

            if (res.statusCode >= 200 && res.statusCode < 300) {
                // Check if the response actually contains an error despite 200 OK (some APIs do this)
                if (parsedData.error) {
                    console.error('\n❌ API Error:');
                    console.error(JSON.stringify(parsedData.error, null, 2));
                } else {
                    console.log('\n✅ API Test Successful!');
                    console.log('Response:', JSON.stringify(parsedData, null, 2));

                    if (parsedData.choices && parsedData.choices.length > 0) {
                        const content = parsedData.choices[0].message
                            ? parsedData.choices[0].message.content
                            : parsedData.choices[0].text;
                        console.log('\nReply:', content);
                    }
                }
            } else {
                console.error('\n❌ API Test Failed.');
                if (parsedData.base_resp) {
                    console.error(`Code: ${parsedData.base_resp.status_code}`);
                    console.error(`Message: ${parsedData.base_resp.status_msg}`);
                }
                console.log('Full Response:', JSON.stringify(parsedData, null, 2));
            }
        } catch (e) {
            console.error('Error parsing response:', e);
            console.log('Raw Response:', data);
        }
    });
});

req.on('error', (e) => {
    console.error(`Problem with request: ${e.message}`);
});

req.write(postData);
req.end();
