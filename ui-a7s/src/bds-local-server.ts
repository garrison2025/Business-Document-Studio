import handler from '@tanstack/react-start/server-entry'

// This starts only the A7s/TanStack UI under Node. Do not start the cloud
// adapter, media APIs, accounts, billing or analytics for this local trial.
export default {
  fetch(request: Request) {
    const url = new URL(request.url)
    if (url.pathname === '/workspace/index.html') {
      return new Response(null, { status: 308, headers: { Location: '/workspace/' + url.search } })
    }
    return handler.fetch(request)
  },
}
