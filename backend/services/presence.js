// Qui est connecté en ce moment (un utilisateur peut avoir plusieurs appareils connectés)
const sockets = new Map();

export function trackPresence(io) {
  io.on('connection', socket => {
    const id = socket.userId;
    if (!sockets.has(id)) sockets.set(id, new Set());
    sockets.get(id).add(socket.id);
    socket.on('disconnect', () => {
      const s = sockets.get(id);
      if (!s) return;
      s.delete(socket.id);
      if (!s.size) sockets.delete(id);
    });
  });
}

export const isOnline = id => (sockets.get(Number(id)) || new Set()).size > 0;
export const onlineCount = () => sockets.size;
