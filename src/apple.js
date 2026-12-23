// 이 맥에서 띄웠고 tools/apple-local.sh로 자료를 준비했을 때만 Apple 공식 모델과 아이콘을 씁니다. 공개본에서는 항상 null입니다.
export const appleLocal = ['localhost', '127.0.0.1'].includes(location.hostname)
  ? fetch('/apple-local/manifest.json').then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null)).catch(() => null)
  : Promise.resolve(null);
export const applePath = (name) => `/apple-local/${encodeURI(name)}`;
