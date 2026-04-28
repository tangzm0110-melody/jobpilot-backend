import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const API_KEY = process.env.QWEN_API_KEY;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Forward stream response to frontend
function forwardStream(res, sourceResponse) {
  res.setHeader('Content-Type', sourceResponse.headers.get('content-type') || 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  
  const reader = sourceResponse.body.getReader();
  const decoder = new TextDecoder('utf-8');
  
  async function pump() {
    try {
      const { done, value } = await reader.read();
      if (done) {
        res.end();
        return;
      }
      res.write(value);
      pump();
    } catch (error) {
      console.error('[Server] Stream error:', error);
      res.end();
    }
  }
  
  pump();
}

// 1. Parse Resume with Vision API
app.post('/api/parse-resume', async (req, res) => {
  try {
    const { base64Image, fileType } = req.body;
    
    const messages = [
      {
        "role": "user",
        "content": [
          { "type": "text", "text": "请将这张简历图片的内容完整提取为纯文本。只输出简历图片转文字，不要输出简历以外的任何内容。" },
          { "type": "image_url", "image_url": { "url": `data:image/jpeg;base64,${base64Image}` } }
        ]
      }
    ];
    
    const requestBody = {
      model: "qwen3-vl-plus",
      messages: messages,
      temperature: 0.2
    };
    
    const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Server] Vision API error:', response.status, errorText);
      return res.status(response.status).json({ error: errorText });
    }
    
    const data = await response.json();
    if (data.choices && data.choices.length > 0 && data.choices[0].message) {
      return res.json({ content: data.choices[0].message.content });
    } else {
      return res.status(500).json({ error: 'Invalid response from API' });
    }
  } catch (error) {
    console.error('[Server] Parse resume error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 2. Parse JD Image API
app.post('/api/parse-jd', async (req, res) => {
  try {
    const { base64Image } = req.body;
    
    const messages = [
      {
        "role": "user",
        "content": [
          {
            "type": "text",
            "text": "你是一个专业的招聘助手。请分析这张 JD（职位描述）截图，提取以下信息并以 JSON 格式返回：\n1. title: 岗位名称\n2. description: 完整的职位描述文字内容（包含职责、要求等全部文字）。\n\n请只返回 JSON 对象，不要有其他描述文字。"
          },
          { "type": "image_url", "image_url": { "url": `data:image/jpeg;base64,${base64Image}` } }
        ]
      }
    ];
    
    const requestBody = {
      model: "qwen3-vl-plus",
      messages: messages,
      temperature: 0.2
    };
    
    const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Server] JD Parse error:', response.status, errorText);
      return res.status(response.status).json({ error: errorText });
    }
    
    const data = await response.json();
    if (data.choices && data.choices.length > 0 && data.choices[0].message) {
      return res.json({ content: data.choices[0].message.content });
    } else {
      return res.status(500).json({ error: 'Invalid response from API' });
    }
  } catch (error) {
    console.error('[Server] Parse JD error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 3. Start Deep Analysis (Streaming)
app.post('/api/deep-analysis', async (req, res) => {
  try {
    const { systemPrompt, userPrompt } = req.body;
    
    const requestBody = {
      model: "qwen3.6-flash",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.7,
      stream: true,
      extra_body: {
        enable_search: true
      }
    };
    
    const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Server] Deep Analysis error:', response.status, errorText);
      return res.status(response.status).json({ error: errorText });
    }
    
    forwardStream(res, response);
  } catch (error) {
    console.error('[Server] Deep Analysis error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 4. Start Advice Analysis (Streaming)
app.post('/api/advice-analysis', async (req, res) => {
  try {
    const { systemPrompt, userPrompt } = req.body;
    
    const requestBody = {
      model: "qwen3.6-flash",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.7,
      stream: true,
      extra_body: {
        enable_search: true
      }
    };
    
    const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Server] Advice Analysis error:', response.status, errorText);
      return res.status(response.status).json({ error: errorText });
    }
    
    forwardStream(res, response);
  } catch (error) {
    console.error('[Server] Advice Analysis error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`[Server] JobPilot Backend running on http://localhost:${PORT}`);
  console.log(`[Server] API Key configured: ${API_KEY ? 'Yes' : 'No'}`);
});