// Sair do portal do membro sem deixar nada no aparelho, mesmo sem rede.
import { liveOffline } from './live-offline.mjs';
import { clearLiveCheckpoint, clearLiveResume } from './live-resume.mjs';
import { clearLiveSeeds } from './live-prefetch.mjs';
import { forgetStoredSession } from '../auth/stored-session.mjs';

export { storedSessionUserId, forgetStoredSession } from '../auth/stored-session.mjs';

// Tudo o que o portal do membro guardou neste aparelho.
export async function wipeMemberDevice() {
  try { clearLiveCheckpoint(); clearLiveResume(); clearLiveSeeds(); } catch { /* armazenamento indisponível */ }
  await liveOffline.wipe();
}

// Sair: apaga primeiro o que é local; se o servidor não responder (sem rede), a sessão guardada também é apagada aqui.
export async function signOutHere(auth, options) {
  await wipeMemberDevice();
  let failed = false;
  try { const r = await auth.signOut(options); failed = Boolean(r?.error); } catch { failed = true; }
  if (failed) { try { await auth.stopAutoRefresh?.(); } catch { /* segue */ } forgetStoredSession(); }
  return !failed;
}
