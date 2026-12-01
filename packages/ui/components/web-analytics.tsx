/**
 * Cloudflare Web Analytics (visitors, pages, countries, devices; no cookies). `tokens` is one site token, or
 * "host=token,host=token" when one app is served on several addresses (each address is its own Cloudflare site).
 * Renders nothing when no token is set. Put it in the root layout's <body>.
 */
export function WebAnalytics({ tokens }: { tokens?: string }) {
  const value = (tokens ?? "").trim();
  if (!value) return null;
  const code = `(function(){var v=${JSON.stringify(value)},h=location.hostname.replace(/^www\\./,''),t=v;if(v.indexOf('=')>-1){t='';v.split(',').forEach(function(p){var kv=p.split('=');if(kv[0].trim().replace(/^www\\./,'')===h)t=(kv[1]||'').trim();});}if(!t)return;var s=document.createElement('script');s.defer=true;s.src='https://static.cloudflareinsights.com/beacon.min.js';s.setAttribute('data-cf-beacon',JSON.stringify({token:t}));document.head.appendChild(s);})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
