import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true, methods: ['GET','POST'] }, maxHttpBufferSize: 1e5 });
const PORT = process.env.PORT || 3000;
const CAPACITY = 10;
const players = new Map();
app.get('/health', (_req, res) => res.json({ ok: true, game: 'NEXA RP', online: players.size, capacity: CAPACITY }));
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const clean = (v, max=24) => String(v ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0,max);
function snapshot(id, p) { return { socketId:id, name:p.name, playerId:p.playerId, job:p.job, x:p.x, z:p.z, rotation:p.rotation }; }
io.on('connection', socket => {
  socket.on('join-player', (data={}, ack=()=>{}) => {
    if (players.has(socket.id)) return ack({ ok:true, count:players.size });
    if (players.size >= CAPACITY) return ack({ ok:false, message:'ظرفیت شهر تکمیل است؛ بعداً دوباره تلاش کن.' });
    const p = {
      name: clean(data.name,24) || 'بازیکن',
      playerId: clean(data.id,32),
      job: clean(data.job,24) || 'شهروند',
      x: Number.isFinite(+data.x) ? Math.max(-10000,Math.min(10000,+data.x)) : 0,
      z: Number.isFinite(+data.z) ? Math.max(-10000,Math.min(10000,+data.z)) : 8,
      rotation: 0
    };
    players.set(socket.id,p);
    socket.emit('player-list', [...players.entries()].filter(([id])=>id!==socket.id).map(([id,v])=>snapshot(id,v)));
    socket.broadcast.emit('player-joined', snapshot(socket.id,p));
    ack({ ok:true, count:players.size });
  });
  socket.on('player-move', data => {
    const p=players.get(socket.id); if(!p || !data) return;
    if(Number.isFinite(+data.x)) p.x=Math.max(-10000,Math.min(10000,+data.x));
    if(Number.isFinite(+data.z)) p.z=Math.max(-10000,Math.min(10000,+data.z));
    if(Number.isFinite(+data.rotation)) p.rotation=+data.rotation;
    if(data.job) p.job=clean(data.job,24);
    socket.broadcast.emit('player-moved', snapshot(socket.id,p));
  });
  socket.on('city-chat', data => {
    const p=players.get(socket.id); if(!p) return;
    const message=clean(data?.text,240); if(!message) return;
    io.emit('city-chat',{ socketId:socket.id, name:p.name, job:p.job, text:message });
  });
  socket.on('disconnect',()=>{
    if(players.delete(socket.id)) io.emit('player-left',{socketId:socket.id});
  });
});
server.listen(PORT,'0.0.0.0',()=>console.log(`NEXA RP listening on ${PORT}; capacity=${CAPACITY}`));
