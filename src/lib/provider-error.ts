/** Map upstream failures to fixed text. Never echo upstream messages, credentials or prompts. */
export async function providerFailure(response: Response, service = "服务商") {
  const data = await response.json().catch(() => null);
  const source = data?.error;
  const message = typeof source === "string" ? source : typeof source?.message === "string" ? source.message : typeof data?.message === "string" ? data.message : "";
  const code = typeof source?.code === "string" ? source.code : typeof data?.code === "string" ? data.code : "";
  const text = `${code} ${message}`;
  let reason = "请求被拒绝，请查看服务商控制台中这次请求的错误详情。";
  if (/insufficient|quota|balance|credit|余额|额度|积分不足|欠费/i.test(text)) reason = "账户余额或调用额度不足，请检查服务商账户。";
  else if (/invalid.api.key|incorrect.api.key|unauthori[sz]ed|authentication|api.?key.*(?:invalid|missing)|密钥.*(?:无效|错误)|token.*(?:invalid|expired)/i.test(text) || response.status === 401) reason = "密钥无效、缺失或已过期，请检查所选服务商的 API Key。";
  else if (/model.*(?:not.found|not.exist|not.support|unavailable)|(?:unknown|invalid|unsupported).*model|模型.*(?:不存在|不支持|不可用)/i.test(text)) reason = "所选模型在当前服务商或通道不可用，请核对模型权限和服务状态。";
  else if (/permission|forbidden|access.denied|权限|未授权|无权/i.test(text) || response.status === 403) reason = "当前密钥或分组没有该模型的调用权限。";
  else if (/rate.limit|too.many|限流|频率|并发/i.test(text) || response.status === 429) reason = "达到调用频率或并发限制，请稍后手动重试。";
  else if (/stream.*(?:not.support|invalid)|(?:unsupported|invalid).*stream|不支持.*流式/i.test(text)) reason = "当前模型通道不支持本次流式参数，请核对接口协议。";
  else if (/context.length|too.long|token.limit|上下文|长度.*超/i.test(text)) reason = "输入内容超过当前模型通道的长度限制。";
  else if (/invalid.request|invalid.*(?:parameter|argument)|unsupported.parameter|missing.required|参数|格式|不能为空/i.test(text)) reason = "接口拒绝了请求参数或格式，请核对当前模型支持的接口协议。";
  return new Error(`${service}请求失败（HTTP ${response.status}）：${reason}`);
}
