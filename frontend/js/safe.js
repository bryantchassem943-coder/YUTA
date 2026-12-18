// Utilitaires de sécurité partagés (échappement HTML, médias de messagerie, socket authentifié).
window.escLk = function (s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
};
const LK_AUDIO = /^data:audio\/(webm|ogg|mpeg|mp4|wav|x-m4a)(;codecs=[a-z0-9.,]+)?;base64,[A-Za-z0-9+\/=]+$/i;
const LK_IMAGE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=]+$/i;
// Seuls les data: URI audio/image strictement valides sont rendus comme médias ; tout le reste est du texte échappé.
window.lkRenderMedia = function (content, viewerFn, audioStyle, imgStyle, imgClass) {
  if (typeof content !== 'string') return '';
  if (LK_AUDIO.test(content)) return `<audio controls src="${content}" style="${audioStyle || ''}"></audio>`;
  if (LK_IMAGE.test(content)) return `<img src="${content}" class="${imgClass || ''}" style="${imgStyle || ''}" onclick="${viewerFn}('${content}')" alt="Photo">`;
  return window.escLk(content);
};
window.lkSocket = function () {
  return io({ auth: { token: localStorage.getItem('novahub_token') } });
};
