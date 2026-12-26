// A stand-in for OpenRouter: its sign in, its key and the model's answers, all served by the test. The chat, its
// approval cards and this page's tools run for real, with no account, no credits and no request to an AI service.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const stream = (delta, finishReason) => {
  const chunk = (content, reason) => `data: ${JSON.stringify({
    id: 'fake', choices: [{ index: 0, delta: content, finish_reason: reason }],
  })}\n\n`;
  return `${chunk({ role: 'assistant', ...delta }, null)}${chunk({}, finishReason)}data: [DONE]\n\n`;
};

const toolCall = ([name, args]) => stream({
  tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name, arguments: JSON.stringify(args) } }],
}, 'tool_calls');

// `script` maps a question to the tool call the model makes for it, as [name, arguments]. After the tool's result
// the model answers "Done.". The returned list holds every request the model received.
export async function useFakeModel(page, script) {
  const requests = [];

  // On the context, not the page: the sign in opens in a window of its own.
  await page.context().route(/^https:\/\/openrouter\.ai\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/auth') {
      const back = new URL(url.searchParams.get('callback_url'));
      back.searchParams.set('code', 'fake-code');
      back.searchParams.set('state', url.searchParams.get('state'));
      await route.fulfill({
        contentType: 'text/html',
        body: `<script>location.replace(${JSON.stringify(back.toString())})</script>`,
      });
    } else if (url.pathname === '/api/v1/auth/keys') {
      await route.fulfill({ headers: CORS, json: { key: 'sk-or-fake' } });
    } else if (url.pathname.startsWith('/api/v1/models/')) {
      await route.fulfill({ headers: CORS, json: { data: { architecture: { input_modalities: ['text'] } } } });
    } else if (url.pathname === '/api/v1/chat/completions') {
      const body = request.postDataJSON();
      requests.push(body);
      const last = body.messages.at(-1);
      const question = JSON.stringify(last.content);
      const match = last.role === 'user' && Object.keys(script).find((key) => question.includes(key));
      await route.fulfill({
        headers: CORS,
        contentType: 'text/event-stream',
        body: match ? toolCall(script[match]) : stream({ content: 'Done.' }, 'stop'),
      });
    } else {
      await route.abort();
    }
  });

  return requests;
}
