# 业务逻辑与规则库 (Business Logic & Rule Library)

## 1. 文档目标
本文件定义了插件内部的硬编码逻辑、预设过滤名单以及数据抓取的具体校验规则，作为 AI 编写业务逻辑的核心参考。

---

## 2. 负向过滤黑名单 (Negative Filter Lists)
当用户在 UI 中勾选“排除”选项时，程序需自动在搜索指令末尾追加以下关键词。

### 2.1 B2C 及零售平台 (B2C & Retail)
`amazon, ebay, aliexpress, etsy, walmart, shopee, lazada, target, bestbuy, wish.com, dhgate`

### 2.2 中国同行及 B2B 平台 (Chinese Competitors & B2B Hubs)
`alibaba.com, made-in-china.com, globalsources.com, tradeindia.com, indiamart.com, 1688.com`

### 2.3 行业黄页与目录 (Directories & Yellowpages)
`yellowpages.com, yelp.com, thomasnet.com, europages.com, kompass.com, zoominfo.com`

---

## 3. 客户类型与关键词映射逻辑 (Target Type Mapping)
AI 在生成指令时，应参考以下“身份词”来增强 `intitle:` 或 `inurl:` 的搜索效果：

| 目标类型 (Type) | 核心身份词 (Identity Keywords) |
| :--- | :--- |
| **分销商/批发商** | `distributor, wholesaler, dealer, importer, supplier` |
| **工程商/承包商** | `contractor, construction, engineering, installer, builder` |
| **设计院/工作室** | `design studio, architect, interior design, consultant` |
| **终端品牌商** | `brand, manufacturer, factory, official store` |

---

## 4. 联系方式嗅探逻辑 (Data Extraction Rules)
插件在 Content Script 中执行扫描时，需遵循以下优先级和校验规则：

### 4.1 邮箱提取 (Email)
* **正则表达式**: `/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g`
* **过滤逻辑**: 自动排除常见的图片后缀（如 `.png`, `.jpg`, `.gif`）或无意义字符串（如 `example@email.com`）。

### 4.2 电话提取

- 正则表达式：`/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g`

### 4.3 社交媒体链接 (Social Media)
* **LinkedIn**: 匹配包含 `linkedin.com/company/` 或 `linkedin.com/in/` 的链接。
* **WhatsApp**: 匹配包含 `wa.me/`, `api.whatsapp.com`, 或页面中符合拨号格式的数字。
* **Facebook/Instagram**: 匹配对应的官方域名链接。

---

## 5. 频率控制与安全策略 (Anti-Bot Logic)
为防止谷歌搜索出现验证码（CAPTCHA），“一键并发执行”模块必须实现以下逻辑：

* **执行间隔**: 每打开一个新标签页，随机延迟 `1500ms` 至 `3500ms`。
* **单次上限**: 建议单次批量打开不得超过 8 个标签页。
* **静默检测**: 如果检测到搜索结果页包含 "Our systems have detected unusual traffic"，应立即停止后续操作并弹窗提示用户。

---

## 6. 指令优化预设 (Dorks Optimization)
AI 生成的指令应默认包含以下“洁癖”设置：
1.  **排除新闻/招聘**: `-inurl:news -inurl:job -inurl:careers`。
2.  **强制包含联系页面**: 可选性追加 `(inurl:contact OR inurl:about)` 以提高触达率。