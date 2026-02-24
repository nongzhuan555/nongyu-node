const express = require("express");
const env = require("../config/env");

const router = express.Router();

const buildApiUrl = () => {
  const baseUrl = env.ai.zhipuBaseUrl || "https://open.bigmodel.cn/api/paas/v4";
  return `${baseUrl.replace(/\/$/, "")}/chat/completions`;
};

router.post("/ai/chat", async (req, res) => {
  try {
    if (!env.ai.zhipuApiKey) {
      res.status(500).json({ status: "error", message: "AI 配置缺失" });
      return;
    }

    const body = req.body || {};
    const { name, weather, time_period, temperature, max_tokens, top_p, thinking } = body;

    if (!name || !weather || !time_period) {
      res
        .status(400)
        .json({ status: "error", message: "name、weather、time_period 不能为空" });
      return;
    }

    // 根据前端参数拼接提示词
    const prompt = `${name}同学所在的校区天气为${weather}，现在是${time_period}时段，请你结合这些信息生成一段用户打开此app首页时的问候语，要求语言简练，富有诗意和高级感，字数不少于25字且不超过35字，并且文案中必须包含“${name}”以增强亲切感`;

    const payload = {
      model: "glm-4.7-flash",
      messages: [
        { role: "system", content: "你是一个简洁且友好的中文助理。" },
        { role: "user", content: prompt }
      ]
    };

    if (typeof temperature === "number") {
      payload.temperature = temperature;
    }
    if (typeof top_p === "number") {
      payload.top_p = top_p;
    }

    const isThinkingEnabled =
      thinking && typeof thinking === "object" && thinking.type === "enabled";
    const defaultMaxTokens = isThinkingEnabled ? 1024 : 128;
    const requestedMaxTokens = typeof max_tokens === "number" ? max_tokens : defaultMaxTokens;
    const maxTokensCap = isThinkingEnabled ? 1024 : 131072;

    payload.max_tokens = Math.min(requestedMaxTokens, maxTokensCap);
    payload.thinking = isThinkingEnabled ? { type: "enabled" } : { type: "disabled" };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), env.ai.zhipuTimeoutMs);

    // 请求上游智谱模型
    const response = await fetch(buildApiUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.ai.zhipuApiKey}`
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    const contentType = response.headers.get("content-type") || "";
    const responseData = contentType.includes("application/json")
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const message =
        responseData?.error?.message || responseData?.message || "AI 请求失败";
      res.status(response.status).json({ status: "error", message, data: responseData });
      return;
    }

    const content =
      responseData?.choices?.[0]?.message?.content ??
      responseData?.choices?.[0]?.delta?.content ??
      "";
    res.json({ status: "ok", data: { content, raw: responseData } });
  } catch (e) {
    if (e && e.name === "AbortError") {
      res.status(504).json({ status: "error", message: "AI 请求超时" });
      return;
    }
    res.status(500).json({ status: "error", message: e.message });
  }
});

module.exports = router;
