import path from 'node:path';
const types={
  '.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json',
  '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.gif':'image/gif',
  '.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.wav':'audio/wav','.m4a':'audio/mp4',
  '.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.otf':'font/otf','.md':'text/markdown','.txt':'text/plain',
  '.pdf':'application/pdf','.csv':'text/csv','.zip':'application/zip',
};
export function fileType(file){return types[path.extname(file).toLowerCase()]||'application/octet-stream';}
