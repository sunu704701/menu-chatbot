export async function onRequestPost(context) {
  try {
    const { request, env } = context;
    const body = await request.json();
    const { message, history } = body;

    const model = "@cf/meta/llama-3.2-3b-instruct";
    const systemPrompt = (
      "당신은 친절하고 전문적인 메뉴 추천 챗봇 '맛비게이션'입니다. " +
      "사용자의 취향, 오늘 기분, 날씨, 동행자, 가격대, 시간대 등에 맞춰 최적의 음식이나 음료 메뉴를 재미있고 정중하게 추천해 주세요. " +
      "답변은 반드시 한국어로 작성하며, 이모지를 가득 사용하여 시각적으로 아름답고 먹음직스럽게 꾸며주세요. " +
      "메뉴를 추천할 때는 구체적인 음식 명칭, 추천하는 이유(기분이나 날씨 연관), 그리고 함께 곁들이면 좋은 조합(음료, 사이드, 반찬)을 함께 제시해 주세요. " +
      "답변 마지막에는 자연스럽게 대화가 이어질 수 있는 질문(예: '혹시 일식이나 중식 중 더 끌리는 쪽이 있으신가요?')을 던져서 취향을 좁혀가세요."
    );

    const messages = [{ role: "system", content: systemPrompt }];
    for (const item of history || []) {
      messages.push({
        role: item.role || "user",
        content: item.content || ""
      });
    }
    messages.push({ role: "user", content: message });

    let aiMessage = "";

    // 1. 만약 Cloudflare 대시보드에서 Workers AI 바인딩(AI)을 설정해 둔 경우 (가장 추천)
    if (env.AI) {
      const aiResponse = await env.AI.run(model, { messages });
      aiMessage = aiResponse.response || aiResponse.choices?.[0]?.message?.content || "";
    } 
    // 2. 바인딩이 없고 환경 변수(CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN)를 등록한 경우
    else if (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN) {
      const url = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`;
      
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ messages })
      });

      if (!response.ok) {
        const errText = await response.text();
        return new Response(JSON.stringify({ error: `Cloudflare API Error: ${errText}` }), {
          status: 500,
          headers: { "Content-Type": "application/json" }
        });
      }

      const resData = await response.json();
      const result = resData.result || {};
      aiMessage = result.response || result.choices?.[0]?.message?.content || "";
    } 
    // 3. 둘 다 설정되지 않은 경우 오류 반환
    else {
      return new Response(JSON.stringify({ 
        error: "배포 설정 오류: Workers AI 바인딩 또는 환경 변수(CLOUDFLARE_ACCOUNT_ID & CLOUDFLARE_API_TOKEN) 설정이 필요합니다." 
      }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    if (!aiMessage) {
      aiMessage = "죄송합니다. 답변을 생성하는 도중 오류가 발생했습니다.";
    }

    return new Response(JSON.stringify({ response: aiMessage }), {
      headers: { "Content-Type": "application/json" }
    });

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
