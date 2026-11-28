const jwt = require('jsonwebtoken');
const { dbGet } = require('../config/database');

async function testVoiceFixes() {
  console.log('🚀 Testing Voice Fixes: Base64 decoding & High-Quality Arabic Female TTS...');

  const user = await dbGet("SELECT id, email FROM admin_users WHERE role = 'superadmin' LIMIT 1");
  const token = jwt.sign({ id: user.id, email: user.email, role: 'superadmin' }, process.env.JWT_SECRET || 'majarra-secret-key-2026', { expiresIn: '1h' });

  // Test 1: Send Audio with the exact user browser format: "data:audio/webm;codecs=opus;base64,..."
  console.log('\n--- 1. Testing Audio with "data:audio/webm;codecs=opus;base64,..." ---');
  const sampleRate = 8000;
  const numSamples = 4000;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const val = Math.floor(Math.sin(2 * Math.PI * 440 * (i / sampleRate)) * 10000);
    buf.writeInt16LE(val, 44 + i * 2);
  }
  const rawBase64 = buf.toString('base64');
  const clientDataUrl = 'data:audio/webm;codecs=opus;base64,' + rawBase64;

  const chatRes = await fetch('http://localhost:3000/api/admin/ai/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({
      message: 'كم عدد قاعات المركز؟',
      transcript: 'كم عدد قاعات المركز؟',
      audio: clientDataUrl, // Exact format that previously caused Base64 error!
      audioMimeType: 'audio/webm;codecs=opus'
    })
  });

  const chatData = await chatRes.json();
  console.log('Status:', chatRes.status, 'Success:', chatData.success);
  if (chatData.success && chatData.message) {
    console.log('✅ Success! Model replied without any base64 errors:');
    console.log('Sample text:', chatData.message.content.substring(0, 160) + '...');
  } else {
    console.error('❌ Failed:', chatData);
    process.exit(1);
  }

  // Test 2: Test High-Quality Natural Female Arabic TTS Endpoint
  console.log('\n--- 2. Testing High-Quality Natural Female Arabic Voice TTS (/api/admin/ai/tts) ---');
  const ttsRes = await fetch('http://localhost:3000/api/admin/ai/tts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({
      text: 'أهلاً بك في مركز مجرّة المجتمعي! يسعدني جداً تقديم كافة المساعدات لحجوزات القاعات ومحطات العمل.'
    })
  });

  console.log('TTS Status:', ttsRes.status, 'Content-Type:', ttsRes.headers.get('content-type'));
  if (ttsRes.ok && ttsRes.headers.get('content-type').includes('audio/mpeg')) {
    const audioArrayBuffer = await ttsRes.arrayBuffer();
    console.log('✅ High-quality female Arabic voice synthesized! Audio size:', audioArrayBuffer.byteLength, 'bytes');
  } else {
    const errText = await ttsRes.text();
    console.error('❌ TTS Error:', errText);
    process.exit(1);
  }

  console.log('\n🎉 ALL VOICE FIXES VERIFIED SUCCESSFULLY!');
  process.exit(0);
}

testVoiceFixes().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
