// server.js
const WebSocket = require("ws");

const PORT = process.env.PORT || 8080;

// Cria servidor WebSocket
const wss = new WebSocket.Server({ port: PORT }, () => {
  console.log(`✅ Servidor WebSocket ROADIC rodando na porta ${PORT}`);
});

// Quando um cliente conecta
wss.on("connection", (ws) => {
  console.log("📡 Novo cliente conectado.");

  // Mensagens recebidas de um cliente
  ws.on("message", (message) => {
    console.log(`📨 Mensagem recebida: ${message}`);

    // Repassa para todos os clientes conectados (broadcast)
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message.toString());
      }
    });
  });

  // Quando cliente desconecta
  ws.on("close", () => {
    console.log("❌ Cliente desconectado.");
  });

  // Caso ocorra erro
  ws.on("error", (err) => {
    console.error("⚠️ Erro no cliente:", err.message);
  });
});
