// Verbindungen über PeerJS (WebRTC). Der Gastgeber ist der Server, Gäste verbinden sich mit seinem Raumcode.
const PREFIX = "tombola-napoletana-";
const BEAT = 2500, DEAD = 9000;

const keepOnline = (peer) => peer.on("disconnected", () => setTimeout(() => !peer.destroyed && peer.disconnected && peer.reconnect(), 2500));

// onJoin(conn, nachricht) ordnet die Verbindung einem Spieler zu, danach kommen seine Nachrichten bei onMessage an.
export function openRoom(code, { onMessage, onLeave, onStatus }) {
  const conns = new Set();
  let peer, tries = 0;
  const drop = (conn) => {
    if (!conns.delete(conn)) return;
    conn.close();
    onLeave(conn);
  };
  function open() {
    onStatus("opening");
    peer = new Peer(PREFIX + code, window.PEER_OPTIONS);
    peer.on("open", () => onStatus("ok"));
    peer.on("connection", (conn) => {
      conn.seen = Date.now();
      conns.add(conn);
      conn.on("data", (m) => {
        conn.seen = Date.now();
        if (m?.t === "beat") conn.send({ t: "beat" });
        else if (m && typeof m === "object") onMessage(conn, m);
      });
      conn.on("close", () => drop(conn));
    });
    keepOnline(peer);
    peer.on("error", (e) => {
      if (e.type === "unavailable-id" && tries++ < 20) { // nach dem Neuladen ist die alte Kennung noch kurz belegt
        peer.destroy();
        setTimeout(open, 3000);
      } else if (e.type !== "peer-unavailable") onStatus("error");
    });
  }
  open();
  setInterval(() => conns.forEach((c) => Date.now() - c.seen > DEAD && drop(c)), BEAT);
}

export function joinRoom(code, hello, { onMessage, onStatus, onMissing }) {
  let peer, conn, seen, found = false, again;
  function connect() {
    clearTimeout(again);
    peer?.destroy();
    onStatus("connecting");
    seen = Date.now();
    const mine = (peer = new Peer(window.PEER_OPTIONS));
    const retry = () => {
      if (mine !== peer) return;
      conn = null;
      onStatus("lost");
      clearTimeout(again);
      again = setTimeout(connect, 2000);
    };
    mine.on("open", () => {
      if (mine !== peer || conn) return;
      const c = mine.connect(PREFIX + code, { reliable: true });
      c.on("open", () => {
        conn = c;
        found = true;
        seen = Date.now();
        onStatus("ok");
        c.send(hello());
      });
      c.on("data", (m) => {
        seen = Date.now();
        if (m?.t !== "beat") onMessage(m);
      });
      c.on("close", retry);
    });
    keepOnline(mine);
    mine.on("error", (e) => {
      if (e.type === "peer-unavailable" && !found) {
        peer = null;
        mine.destroy();
        onMissing();
      } else retry();
    });
  }
  conn = null;
  connect();
  const check = () => {
    if (!peer) return;
    if (Date.now() - seen > DEAD) { conn = null; connect(); }
    else if (conn?.open) conn.send({ t: "beat" });
  };
  setInterval(check, BEAT);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && check());
  return (m) => conn?.open && conn.send(m);
}
