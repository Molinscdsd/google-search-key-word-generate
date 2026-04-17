import axios from 'axios';

interface LLMConfig {
  apiKey: string;
  baseUrl: string;
  model?: string;
}

type ChatCompletionsResponse = {
  choices?: Array<{
    message?: {
      content?: string
    }
  }>
}

interface LLMInput {
  product: string;
  country: string;
  target_types: string[];
  exclude_options: {
    b2c: boolean;
    chinese_competitors: boolean;
    directories: boolean;
  };
}

interface LLMStrategy {
  label: string;
  query: string;
  reason: string;
}

interface LLMResponse {
  strategies: LLMStrategy[];
}

export class LLMService {
  private static NEGATIVE_FILTERS = {
    b2c: '-amazon -ebay -aliexpress -etsy -walmart -shopee -lazada -target -bestbuy -wish.com -dhgate',
    chinese_competitors: '-site:alibaba.com -site:made-in-china.com -site:globalsources.com -site:tradeindia.com -site:indiamart.com -site:1688.com',
    directories: '-site:yellowpages.com -site:yelp.com -site:thomasnet.com -site:europages.com -site:kompass.com -site:zoominfo.com'
  };

  private static DEFAULT_FILTERS = '-inurl:news -inurl:job -inurl:careers';

  static async generateKeywords(input: LLMInput, config: LLMConfig): Promise<LLMResponse> {
    const endpoint = this.normalizeChatCompletionsEndpoint(config.baseUrl);
    const model = String(config.model ?? '').trim();
    if (!model) {
      throw new Error('未配置模型 ID，请在插件设置中填写服务商支持的 model 名称')
    }

    const systemPrompt = `你是一位拥有 20 年经验的 B2B 资深外贸专家。你的任务是根据用户提供的产品和目标市场，生成 5 条最高效的谷歌搜索指令。
必须遵守的语法规则：
* 使用 intitle: 锁定目标客户的身份关键词。
* 使用 site:.country_code 锁定特定国家的域名（如阿联酋使用 site:.ae）。
* 始终包含负向过滤关键词以排除噪音数据。
* 生成的指令必须可以直接复制到谷歌搜索框使用。

逻辑思考：
* 不要只搜索“产品名”，要搜索“购买该产品的公司类型”。
* 联想产品的下游应用场景。
* 语言本地化：如果目标国家是非英语国家（如德国、法国、西班牙），请在 5 条指令中至少包含 1-2 条使用当地语言编写的搜索词。

输出规范：
AI 必须返回严格的 JSON 格式，以便插件解析。严禁输出任何多余的解释文字。
{
  "strategies": [
    {
      "label": "维度名称",
      "query": "搜索指令",
      "reason": "推荐理由"
    }
  ]
}`;

    const userPrompt = `输入参数：
${JSON.stringify(input, null, 2)}

请基于以上参数生成 5 条搜索策略。`;

    const requestBodyBase = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    }

    const headers = {
      'Authorization': `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json'
    }

    const axiosConfig = {
      headers,
      timeout: 30000
    }

    try {
      let responseData: ChatCompletionsResponse
      try {
        const response = await axios.post(endpoint, { ...requestBodyBase, response_format: { type: 'json_object' } }, axiosConfig)
        responseData = response.data as ChatCompletionsResponse
      } catch (error: any) {
        const status = error?.response?.status
        if (status !== 400) throw error
        const response = await axios.post(endpoint, requestBodyBase, axiosConfig)
        responseData = response.data as ChatCompletionsResponse
      }

      const content = responseData?.choices?.[0]?.message?.content
      if (!content) {
        throw new Error('AI 返回内容为空')
      }

      const result = this.parseJsonFromModelContent(content) as LLMResponse;
      
      // 自动追加负向过滤黑名单
      result.strategies = result.strategies.map(strategy => {
        let finalQuery = strategy.query;
        
        // 追加默认过滤器
        if (!finalQuery.includes('-inurl:news')) {
          finalQuery += ` ${this.DEFAULT_FILTERS}`;
        }

        // 追加用户勾选的黑名单
        if (input.exclude_options.b2c) {
          finalQuery += ` ${this.NEGATIVE_FILTERS.b2c}`;
        }
        if (input.exclude_options.chinese_competitors) {
          finalQuery += ` ${this.NEGATIVE_FILTERS.chinese_competitors}`;
        }
        if (input.exclude_options.directories) {
          finalQuery += ` ${this.NEGATIVE_FILTERS.directories}`;
        }

        return {
          ...strategy,
          query: finalQuery.trim()
        };
      });

      return result;
    } catch (error: any) {
      const status = error?.response?.status
      const data = error?.response?.data
      const detail =
        typeof data === 'string'
          ? data
          : data
            ? JSON.stringify(data)
            : ''

      const message = status
        ? `AI 请求失败（${status}）${detail ? `：${detail}` : ''}`
        : (error?.message || 'AI 请求失败')

      throw new Error(message)
    }
  }

  private static normalizeChatCompletionsEndpoint(baseUrl: string) {
    const trimmed = String(baseUrl || '').trim()
    if (!trimmed) return ''
    const normalized = trimmed.replace(/\/+$/, '')
    if (normalized.endsWith('/chat/completions')) return normalized
    if (normalized.includes('api.openai.com') && !normalized.endsWith('/v1')) {
      return `${normalized}/v1/chat/completions`
    }
    if (normalized.endsWith('/v1')) return `${normalized}/chat/completions`
    return `${normalized}/chat/completions`
  }

  private static parseJsonFromModelContent(content: string) {
    try {
      return JSON.parse(content)
    } catch {
      const match = content.match(/\{[\s\S]*\}/)
      if (!match) {
        throw new Error('AI 返回不是 JSON，请在设置中检查 Base URL / 模型是否兼容 OpenAI Chat Completions')
      }
      return JSON.parse(match[0])
    }
  }
}
