export const speechPermissionError = "配音服务拒绝访问（HTTP 403）。当前 VOLCENGINE_TTS_API_KEY 未开通豆包语音合成 3.0，或没有所选 3.0 音色权限。请在火山引擎豆包语音控制台为同一项目开通 3.0 并更新 API Key，然后点“继续生成”；已完成的分镜和画面会继续复用。";

export function isSpeechPermissionError(error: unknown) {
  return error instanceof Error && /HTTP 403\b/.test(error.message);
}
