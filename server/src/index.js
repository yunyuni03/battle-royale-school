import { startServer } from './app.js';

const PORT = Number(process.env.PORT) || 2567;
await startServer(PORT);
console.log(`게임 서버 실행 중: http://localhost:${PORT}`);
