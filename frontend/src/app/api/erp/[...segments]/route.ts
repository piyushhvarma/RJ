import { NextRequest, NextResponse } from 'next/server';

const api = process.env.ERP_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
const sessionCookie = 'gl_owner_session';
const privateHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

async function forward(request: NextRequest, context: { params: Promise<{ segments: string[] }> }) {
  const { segments } = await context.params;
  // Allow filenames and legacy IDs while keeping every parameter a single path segment.
  if (segments.some(segment => !segment || segment === '.' || segment === '..' ||
      /[/\\\u0000-\u001f]/.test(segment))) {
    return new Response(null, { status: 400 });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD' &&
      request.headers.get('origin') !== request.nextUrl.protocol + '//' + request.headers.get('host')) {
    return new Response(null, { status: 403 });
  }

  const path = segments.join('/');
  if (path === 'auth/logout' && request.method === 'POST') {
    const response = new NextResponse(null, { status: 204, headers: privateHeaders });
    response.cookies.delete(sessionCookie);
    response.cookies.delete('gl_token');
    return response;
  }
  const login = path === 'auth/login' && request.method === 'POST';
  const token = request.cookies.get(sessionCookie)?.value;
  if ((!login && !token) || (segments[0].toLowerCase() === 'auth' && !login)) {
    return new Response(null, { status: 401, headers: privateHeaders });
  }

  const upstream = new URL(api.replace(/\/$/, '') + '/' + segments.map(encodeURIComponent).join('/'));
  upstream.search = request.nextUrl.search;
  upstream.searchParams.delete('token');
  const headers = new Headers();
  for (const key of ['content-type', 'x-book']) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (!login) headers.set('Authorization', 'Bearer ' + token);
  const options: RequestInit & { duplex: 'half' } = {
    method: request.method, headers, body: request.body, duplex: 'half',
    redirect: 'error', cache: 'no-store',
  };
  const result = await fetch(upstream, options);
  if (login && result.ok) {
    const { accessToken, user } = await result.json();
    const response = NextResponse.json({ user }, { headers: privateHeaders });
    response.cookies.set(sessionCookie, accessToken, {
      httpOnly: true, sameSite: 'strict', secure: request.nextUrl.protocol === 'https:', path: '/',
    });
    response.cookies.delete('gl_token');
    return response;
  }
  const responseHeaders = new Headers(privateHeaders);
  for (const key of ['content-type', 'content-disposition', 'content-security-policy']) {
    const value = result.headers.get(key);
    if (value) responseHeaders.set(key, value);
  }
  return new Response(result.body, { status: result.status, headers: responseHeaders });
}

export { forward as GET, forward as POST, forward as PATCH };
