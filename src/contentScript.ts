// Content script for extracting contact information
console.log('Google LeadGen AI content script loaded')

// 严格按照 Business Logic & Rule Library.md 中的正则定义
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
const PHONE_REGEX = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g

// 社交媒体匹配规则
const SOCIAL_PATTERNS = {
  linkedin: /linkedin\.com\/(?:company|in)\/[^\s"'<>]+/gi,
  whatsapp: /(?:wa\.me\/|api\.whatsapp\.com\/)[^\s"'<>]+/gi,
  facebook: /facebook\.com\/[^\s"'<>]+/gi,
  instagram: /instagram\.com\/[^\s"'<>]+/gi
}

interface ContactInfo {
  emails: string[]
  phones: string[]
  websites: string[]
  socialLinks: {
    linkedin?: string
    facebook?: string
    whatsapp?: string
    instagram?: string
  }
}

// 检测谷歌验证码
function checkCaptcha() {
  const pageText = document.body.innerText;
  if (pageText.includes("Our systems have detected unusual traffic")) {
    const chromeRuntime = (globalThis as any).chrome?.runtime
    if (chromeRuntime?.sendMessage) {
      chromeRuntime.sendMessage({
        type: 'CAPTCHA_DETECTED',
        data: { url: window.location.href }
      })
    }
    return true;
  }
  return false;
}

function extractContactInfo(): ContactInfo {
  const contactInfo: ContactInfo = {
    emails: [],
    phones: [],
    websites: [],
    socialLinks: {}
  }

  if (checkCaptcha()) return contactInfo;

  const htmlContent = document.body.innerHTML;

  // 1. 提取并过滤邮箱
  const emailMatches = htmlContent.match(EMAIL_REGEX)
  if (emailMatches) {
    const forbiddenExtensions = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'];
    contactInfo.emails = [...new Set(emailMatches)].filter(email => {
      const lowerEmail = email.toLowerCase();
      // 排除图片后缀和测试邮箱
      return !forbiddenExtensions.some(ext => lowerEmail.endsWith(ext)) && 
             lowerEmail !== 'example@email.com' &&
             lowerEmail !== 'user@example.com';
    });
  }

  // 2. 提取电话号码
  const phoneMatches = htmlContent.match(PHONE_REGEX)
  if (phoneMatches) {
    contactInfo.phones = [...new Set(phoneMatches)];
  }

  // 3. 提取社交媒体链接
  Object.entries(SOCIAL_PATTERNS).forEach(([platform, pattern]) => {
    const matches = htmlContent.match(pattern)
    if (matches && matches.length > 0) {
      // 补全协议头
      const link = matches[0].startsWith('http') ? matches[0] : `https://${matches[0]}`;
      contactInfo.socialLinks[platform as keyof typeof contactInfo.socialLinks] = link;
    }
  })

  // 4. 提取当前网站域名
  contactInfo.websites = [window.location.origin];

  return contactInfo
}

function sendContactInfoToSidePanel(contactInfo: ContactInfo) {
  const chromeRuntime = (globalThis as any).chrome?.runtime
  if (!chromeRuntime?.sendMessage) return

  chromeRuntime.sendMessage({
    type: 'CONTACT_INFO_FOUND',
    data: contactInfo
  })
}

// 页面加载完成后提取
window.addEventListener('load', () => {
  // 延迟执行以等待动态内容
  setTimeout(() => {
    const contactInfo = extractContactInfo()
    sendContactInfoToSidePanel(contactInfo)
  }, 2000)
})

// 监听 DOM 变化（针对 SPA）
let timeoutId: any
const observer = new MutationObserver(() => {
  clearTimeout(timeoutId)
  timeoutId = setTimeout(() => {
    const contactInfo = extractContactInfo()
    sendContactInfoToSidePanel(contactInfo)
  }, 2000)
})

observer.observe(document.body, {
  childList: true,
  subtree: true
})
