import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ROOM_NAME } from '@brs/shared';
import { BattleRoom } from './BattleRoom.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, '../../client/dist');

/** 게임 서버를 만들어 port 에서 실행한다 */
export async function startServer(port) {
  const server = new Server({
    transport: new WebSocketTransport(),
    greet: false,
    express: app => {
      app.get('/health', (_req, res) => res.json({ ok: true }));
      // 배포할 때는 이 서버가 게임 화면(client/dist)도 함께 보내준다
      if (fs.existsSync(clientDist)) app.use(express.static(clientDist));
    },
  });
  server.define(ROOM_NAME, BattleRoom);
  await server.listen(port, '0.0.0.0');
  return server;
}
