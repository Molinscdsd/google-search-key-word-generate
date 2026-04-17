import { LLMService } from './llmService'

const chromeApi = (globalThis as any).chrome
const chromeRuntime = chromeApi?.runtime
const chromeTabs = chromeApi?.tabs
const chromeStorage = chromeApi?.storage?.local

const CONFIG_STORAGE_KEY = 'llmConfig'

type EncryptedString = {
  v: 1
  iv: string
  salt: string
  iter: number
  ct: string
}

type StoredLLMConfig = {
  baseUrl: string
  model?: string
  apiKeyEnc: EncryptedString
}

let unlockedApiKey: string | null = null

if (chromeRuntime?.onInstalled?.addListener) {
  chromeRuntime.onInstalled.addListener(() => {
    console.log('Google LeadGen AI Extension installed')
  })
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

let isExecutionStopped = false;
let generateInFlight = false
let nextGenerateAllowedAt = 0

const bytesToBase64 = (bytes: Uint8Array) => {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

const base64ToBytes = (b64: string) => {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

const deriveAesKey = async (passphrase: string, salt: Uint8Array, iter: number) => {
  const encoder = new TextEncoder()
  const baseKey = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations: iter, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

const encryptString = async (passphrase: string, plaintext: string): Promise<EncryptedString> => {
  const encoder = new TextEncoder()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iter = 200000
  const key = await deriveAesKey(passphrase, salt, iter)
  const ctBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    encoder.encode(plaintext)
  )
  return {
    v: 1,
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
    iter,
    ct: bytesToBase64(new Uint8Array(ctBuffer))
  }
}

const decryptString = async (passphrase: string, encrypted: EncryptedString): Promise<string> => {
  const decoder = new TextDecoder()
  const iv = base64ToBytes(encrypted.iv)
  const salt = base64ToBytes(encrypted.salt)
  const ct = base64ToBytes(encrypted.ct)
  const key = await deriveAesKey(passphrase, salt, encrypted.iter)
  const ptBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    ct as unknown as BufferSource
  )
  return decoder.decode(ptBuffer)
}

const getStoredConfig = async (): Promise<StoredLLMConfig | null> => {
  if (!chromeStorage?.get) return null
  return await new Promise((resolve) => {
    chromeStorage.get([CONFIG_STORAGE_KEY], (result: any) => {
      resolve((result?.[CONFIG_STORAGE_KEY] as StoredLLMConfig | undefined) ?? null)
    })
  })
}

const getRetryAfterMs = (error: any) => {
  const headerValue = error?.response?.headers?.['retry-after']
  if (typeof headerValue === 'string') {
    const seconds = Number(headerValue)
    if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, 120000)
  }
  return 0
}

// Handle messages from popup and content scripts
if (chromeRuntime?.onMessage?.addListener) {
chromeRuntime.onMessage.addListener((request: any, _sender: any, sendResponse: (response: any) => void) => {
  if (request.type === 'GET_LLM_CONFIG') {
    getStoredConfig()
      .then((config) => {
        sendResponse({
          success: true,
          config: config
            ? { baseUrl: config.baseUrl, model: config.model, hasKey: true }
            : { baseUrl: '', model: '', hasKey: false }
        })
      })
      .catch((err) => sendResponse({ success: false, error: err?.message || '读取失败' }))
    return true
  }

  if (request.type === 'GET_LLM_STATUS') {
    getStoredConfig()
      .then((config) => {
        sendResponse({
          success: true,
          hasKey: Boolean(config?.apiKeyEnc),
          isUnlocked: Boolean(unlockedApiKey)
        })
      })
      .catch((err) => sendResponse({ success: false, error: err?.message || '读取失败' }))
    return true
  }

  if (request.type === 'SAVE_LLM_CONFIG') {
    if (!chromeStorage?.set) {
      sendResponse({ success: false, error: 'storage 不可用' })
      return true
    }
    const baseUrl = String(request.data?.baseUrl ?? '').trim()
    const model = String(request.data?.model ?? '').trim()
    const apiKey = String(request.data?.apiKey ?? '').trim()
    const passphrase = String(request.data?.passphrase ?? '')

    if (!baseUrl) {
      sendResponse({ success: false, error: 'API Base URL 不能为空' })
      return true
    }
    if (!apiKey) {
      sendResponse({ success: false, error: 'API Key 不能为空' })
      return true
    }
    if (!model) {
      sendResponse({ success: false, error: '模型 ID 不能为空（请填写服务商提供的 model 名称）' })
      return true
    }
    if (passphrase.length < 8) {
      sendResponse({ success: false, error: '本地加密密码至少 8 位' })
      return true
    }

    encryptString(passphrase, apiKey)
      .then((apiKeyEnc) => {
        const data: StoredLLMConfig = { baseUrl, model, apiKeyEnc }
        chromeStorage.set({ [CONFIG_STORAGE_KEY]: data }, () => {
          unlockedApiKey = apiKey
          sendResponse({ success: true })
        })
      })
      .catch((err) => sendResponse({ success: false, error: err?.message || '保存失败' }))
    return true
  }

  if (request.type === 'UNLOCK_LLM_KEY') {
    const passphrase = String(request.data?.passphrase ?? '')
    if (passphrase.length < 8) {
      sendResponse({ success: false, error: '本地加密密码至少 8 位' })
      return true
    }
    getStoredConfig()
      .then(async (config) => {
        if (!config?.apiKeyEnc) {
          sendResponse({ success: false, error: '未找到已保存的 Key' })
          return
        }
        const apiKey = await decryptString(passphrase, config.apiKeyEnc)
        unlockedApiKey = apiKey
        sendResponse({ success: true })
      })
      .catch((err) => sendResponse({ success: false, error: err?.message || '解锁失败' }))
    return true
  }

  if (request.type === 'GENERATE_KEYWORDS') {
    getStoredConfig()
      .then((config) => {
        if (!config?.baseUrl || !config.apiKeyEnc) {
          sendResponse({ success: false, errorCode: 'NOT_CONFIGURED', error: '请先在设置中配置 API' })
          return
        }
        if (!unlockedApiKey) {
          sendResponse({ success: false, errorCode: 'LOCKED', error: 'API Key 已加密，请先解锁' })
          return
        }

        const now = Date.now()
        if (generateInFlight) {
          sendResponse({ success: false, errorCode: 'IN_FLIGHT', error: '正在生成中，请稍候' })
          return
        }
        if (now < nextGenerateAllowedAt) {
          sendResponse({
            success: false,
            errorCode: 'RATE_LIMIT',
            retryAfterMs: nextGenerateAllowedAt - now,
            error: '请求过于频繁，请稍后再试'
          })
          return
        }

        generateInFlight = true
        const run = async () => {
          const maxAttempts = 3
          for (let attempt = 0; attempt < maxAttempts; attempt++) {
            try {
              const result = await LLMService.generateKeywords(request.data, {
                apiKey: unlockedApiKey as string,
                baseUrl: config.baseUrl,
                model: config.model
              })
              sendResponse({ success: true, strategies: result.strategies })
              return
            } catch (error: any) {
              const status = error?.message?.includes('（429）') ? 429 : error?.response?.status
              if (status !== 429 || attempt === maxAttempts - 1) {
                sendResponse({ success: false, error: error?.message || '生成失败' })
                return
              }

              const retryAfterMsFromHeader = getRetryAfterMs(error)
              const backoffMs = Math.min(15000, 2000 * (attempt + 1) + Math.floor(Math.random() * 1000))
              const waitMs = retryAfterMsFromHeader > 0 ? retryAfterMsFromHeader : backoffMs
              nextGenerateAllowedAt = Date.now() + waitMs
              await delay(waitMs)
            }
          }
        }

        run().finally(() => {
          generateInFlight = false
        })
      })
      .catch((error) => {
        sendResponse({ success: false, error: error?.message || '生成失败' })
      })
    return true // Keep message channel open for async response
  }

  if (request.type === 'OPEN_SEARCH_TABS') {
    const { keywords } = request.data
    isExecutionStopped = false;
    
    // Open tabs with random delay (1500ms - 3500ms) to prevent CAPTCHA
    const openTabsSequentially = async () => {
      for (const keyword of keywords) {
        if (isExecutionStopped) break;

        const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(keyword)}`
        if (chromeTabs?.create) {
          chromeTabs.create({ url: searchUrl, active: false })
        }
        
        // Random delay between 1500ms and 3500ms
        const randomDelay = Math.floor(Math.random() * (3500 - 1500 + 1)) + 1500;
        await delay(randomDelay);
      }
    };

    openTabsSequentially()
      .then(() => sendResponse({ success: true }))
      .catch(err => sendResponse({ success: false, error: err.message }))
    
    return true
  }

  if (request.type === 'CAPTCHA_DETECTED') {
    isExecutionStopped = true;
    console.warn('CAPTCHA detected, stopping execution:', request.data.url);
    // Notify all relevant parts if needed
    return true;
  }
})
}
