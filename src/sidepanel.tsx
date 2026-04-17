import { useState, useEffect } from 'react'
import { Mail, Phone, Globe, User, Copy, Check, Instagram, AlertCircle, Search } from 'lucide-react'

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

function SidePanel() {
  const [contactInfo, setContactInfo] = useState<ContactInfo>({
    emails: [],
    phones: [],
    websites: [],
    socialLinks: {}
  })
  const [copiedItem, setCopiedItem] = useState<string>('')
  const [isCaptcha, setIsCaptcha] = useState(false)

  useEffect(() => {
    // 监听来自 content script 的消息
    const handleMessage = (message: any) => {
      if (message.type === 'CONTACT_INFO_FOUND') {
        setContactInfo(message.data)
        setIsCaptcha(false)
      } else if (message.type === 'CAPTCHA_DETECTED') {
        setIsCaptcha(true)
      }
    }

    const chromeRuntime = (globalThis as any).chrome?.runtime
    const chromeOnMessage = chromeRuntime?.onMessage

    if (chromeOnMessage?.addListener) {
      chromeOnMessage.addListener(handleMessage)
    }

    return () => {
      if (chromeOnMessage?.removeListener) {
        chromeOnMessage.removeListener(handleMessage)
      }
    }
  }, [])

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedItem(text)
      setTimeout(() => setCopiedItem(''), 2000)
    } catch (err) {
      console.error('复制失败:', err)
    }
  }

  return (
    <div className="w-80 h-full bg-[#f8fafc] flex flex-col">
      {/* Header */}
      <div className="p-4 bg-white border-b border-gray-100">
        <h2 className="text-lg font-bold text-[#1e293b] flex items-center gap-2">
          <Globe className="w-5 h-5 text-[#2563eb]" />
          联系方式嗅探
        </h2>
        <p className="text-xs text-[#64748b] mt-1">自动提取当前页面中的公开联系信息</p>
      </div>

      <div className="flex-1 p-4 overflow-y-auto space-y-4">
        {/* 验证码提示 */}
        {isCaptcha && (
          <div className="p-3 bg-red-50 border border-red-100 rounded-lg flex gap-2">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-red-700">检测到谷歌验证码</p>
              <p className="text-[10px] text-red-600">系统已自动停止自动化操作，请手动完成验证。</p>
            </div>
          </div>
        )}

        {/* 邮箱 */}
        {contactInfo.emails.length > 0 && (
          <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-100">
            <h3 className="text-xs font-bold text-[#64748b] mb-3 flex items-center uppercase tracking-wider">
              <Mail className="w-3.5 h-3.5 mr-2 text-[#2563eb]" />
              邮箱地址
            </h3>
            <div className="space-y-2">
              {contactInfo.emails.map((email, index) => (
                <div key={index} className="flex items-center justify-between p-2 bg-[#f8fafc] rounded-lg group">
                  <span className="text-xs text-[#1e293b] truncate font-medium">{email}</span>
                  <button
                    onClick={() => copyToClipboard(email)}
                    className="p-1.5 text-gray-400 hover:text-[#2563eb] hover:bg-white rounded transition-all"
                  >
                    {copiedItem === email ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 电话 */}
        {contactInfo.phones.length > 0 && (
          <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-100">
            <h3 className="text-xs font-bold text-[#64748b] mb-3 flex items-center uppercase tracking-wider">
              <Phone className="w-3.5 h-3.5 mr-2 text-[#2563eb]" />
              电话号码
            </h3>
            <div className="space-y-2">
              {contactInfo.phones.map((phone, index) => (
                <div key={index} className="flex items-center justify-between p-2 bg-[#f8fafc] rounded-lg group">
                  <span className="text-xs text-[#1e293b] font-medium">{phone}</span>
                  <button
                    onClick={() => copyToClipboard(phone)}
                    className="p-1.5 text-gray-400 hover:text-[#2563eb] hover:bg-white rounded transition-all"
                  >
                    {copiedItem === phone ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 网站 */}
        {contactInfo.websites.length > 0 && (
          <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-100">
            <h3 className="text-xs font-bold text-[#64748b] mb-3 flex items-center uppercase tracking-wider">
              <Globe className="w-3.5 h-3.5 mr-2 text-[#2563eb]" />
              来源网站
            </h3>
            <div className="space-y-2">
              {contactInfo.websites.map((website, index) => (
                <div key={index} className="flex items-center justify-between p-2 bg-[#f8fafc] rounded-lg group">
                  <a
                    href={website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#2563eb] hover:underline truncate font-medium"
                  >
                    {website.replace(/^https?:\/\//, '')}
                  </a>
                  <button
                    onClick={() => copyToClipboard(website)}
                    className="p-1.5 text-gray-400 hover:text-[#2563eb] hover:bg-white rounded transition-all"
                  >
                    {copiedItem === website ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 社交媒体 */}
        {(contactInfo.socialLinks.linkedin || contactInfo.socialLinks.facebook || contactInfo.socialLinks.whatsapp || contactInfo.socialLinks.instagram) && (
          <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-100">
            <h3 className="text-xs font-bold text-[#64748b] mb-3 flex items-center uppercase tracking-wider">
              <User className="w-3.5 h-3.5 mr-2 text-[#2563eb]" />
              社交媒体
            </h3>
            <div className="space-y-2">
              {Object.entries(contactInfo.socialLinks).map(([platform, link]) => (
                link && (
                  <div key={platform} className="flex items-center justify-between p-2 bg-[#f8fafc] rounded-lg group">
                    <div className="flex items-center gap-2">
                      {platform === 'instagram' ? <Instagram className="w-3.5 h-3.5 text-pink-500" /> : 
                       platform === 'linkedin' ? <User className="w-3.5 h-3.5 text-blue-700" /> :
                       platform === 'facebook' ? <User className="w-3.5 h-3.5 text-blue-600" /> :
                       <Phone className="w-3.5 h-3.5 text-green-500" />}
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#1e293b] hover:text-[#2563eb] font-medium capitalize"
                      >
                        {platform}
                      </a>
                    </div>
                    <button
                      onClick={() => copyToClipboard(link)}
                      className="p-1.5 text-gray-400 hover:text-[#2563eb] hover:bg-white rounded transition-all"
                    >
                      {copiedItem === link ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                )
              ))}
            </div>
          </div>
        )}

        {/* 无数据提示 */}
        {contactInfo.emails.length === 0 && 
         contactInfo.phones.length === 0 && 
         Object.keys(contactInfo.socialLinks).length === 0 && (
          <div className="text-center py-12 px-6">
            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-gray-50">
              <Search className="w-8 h-8 text-gray-200" />
            </div>
            <p className="text-sm font-bold text-[#1e293b]">暂未发现联系信息</p>
            <p className="text-xs text-[#64748b] mt-2 leading-relaxed">
              请确保您当前访问的是企业官方网站。若页面加装了强防护，请尝试手动核对。
            </p>
          </div>
        )}
      </div>

      {/* Footer Tip */}
      <div className="p-4 bg-white border-t border-gray-100">
        <div className="flex items-center gap-2 text-[#64748b]">
          <AlertCircle className="w-3.5 h-3.5" />
          <span className="text-[10px]">仅提取网页公开可见的联系方式</span>
        </div>
      </div>
    </div>
  )
}

export default SidePanel
