function buildChatHistory(messages = [], options = {}) {
  const limit = Math.max(1, Math.min(100, Math.floor(Number(options.limit) || 20)));
  const outgoingText = String(options.outgoingText || '');
  const images = Array.isArray(options.images) ? options.images.filter((item) => typeof item === 'string' && item.startsWith('data:image/')) : [];
  const skipUserEcho = Boolean(options.skipUserEcho);

  let source = Array.isArray(messages) ? messages.slice() : [];
  const last = source[source.length - 1];
  const alreadyEndsWithPrompt = last?.role === 'user' && String(last.text || '') === outgoingText;
  if (skipUserEcho && !alreadyEndsWithPrompt && outgoingText.trim()) {
    source.push({ role: 'user', text: outgoingText });
  }

  const bounded = source.slice(-limit);
  return bounded.map((message, index) => {
    const parts = [
      { type: 'input_text', text: message.text || (message.imageOmitted ? '[Anexo visual previamente enviado]' : '') },
      ...(message.role === 'user' && index === bounded.length - 1
        ? images.map((image_url) => ({ type: 'input_image', image_url }))
        : []),
    ].filter((part) => part.text || part.image_url);
    return { role: message.role === 'assistant' ? 'assistant' : 'user', content: parts };
  });
}

if (typeof window !== 'undefined') window.NexusChatRequestCore = { buildChatHistory };
if (typeof module !== 'undefined') module.exports = { buildChatHistory };
