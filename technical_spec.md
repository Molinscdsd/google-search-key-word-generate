# 技术架构与选型文档 (Technical Specification)

## 1. 项目概况
* **项目名称**：谷歌外贸获客 AI 插件 (Google LeadGen AI Extension)
* **目标平台**：Google Chrome 浏览器
* **核心目标**：通过 AI 建模生成精准谷歌搜索指令，并自动化嗅探网页公开联系方式。

## 2. 核心技术栈选型
为了确保开发效率、代码质量以及与现代浏览器的兼容性，规定使用以下技术栈：

* **插件规范**：**Chrome Extension Manifest V3** (强制要求，严禁使用已废弃的 V2)。
* **构建工具**：**Vite** + **@crxjs/vite-plugin** (提供热更新支持，自动处理 Manifest 路径)。
* **前端框架**：**React (TypeScript)** (利用 Hooks 管理复杂的搜索状态)。
* **样式处理**：**Tailwind CSS** + **Lucide React (图标库)** (快速构建简洁、专业的外贸工具 UI)。
* **网络请求**：**Axios** (用于调用 LLM API)。

## 3. 架构组件定义 (Components Architecture)
AI 在编程时需遵循以下组件职责划分：

### 3.1 Popup (弹出层)
* **入口**：点击浏览器插件图标。
* **职责**：
    * 提供“产品词、国家、客户类型”的输入表单。
    * 展示 AI 生成的 5 组指令预览。
    * 提供“一键搜索”主按钮。

### 3.2 SidePanel (侧边栏)
* **入口**：通过 `chrome.sidePanel` API 开启。
* **职责**：
    * 当用户在谷歌搜索结果页点击进入企业官网时，侧边栏自动展示。
    * 实时显示从当前页面嗅探到的 Email、LinkedIn、WhatsApp 等信息。

### 3.3 Background Service Worker
* **职责**：
    * 作为中转站，处理与 LLM API 的通信（保护 API Key）。
    * 执行“一键并发打开标签页”逻辑。
    * 维护搜索频率监控，避免触发谷歌验证码。

### 3.4 Content Scripts
* **职责**：
    * 注入到搜索结果页和目标企业官网。
    * 使用正则表达式执行 DOM 扫描，提取公开的联系方式。

## 4. 关键逻辑实现 (Logic Implementation)

### 4.1 AI 指令生成逻辑
* **输入结构**：`{ product: string, country: string, type: string[] }`
* **Prompt 策略**：AI 需返回符合 JSON 数组格式的谷歌高级语法指令（例如：`intitle:distributor "acoustic panel" site:ae`）。

### 4.2 联系方式嗅探正则
* **Email**: `/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g`
* **Social**: 匹配包含 `linkedin.com/company/`, `facebook.com/`, `wa.me/` 等特征字符的链接。

### 4.3 标签页并发控制
* **执行方式**：遍历指令数组，使用 `chrome.tabs.create` 逐个打开。
* **模拟人工**：每个标签页打开之间设置 `1500ms - 3500ms` 的随机延时。

## 5. 数据持久化 (Storage)
* **chrome.storage.local**：
    * 存储用户的 API Key (加密存储建议)。
    * 存储排除列表 (Exclude List)：如 `amazon.com`, `ebay.com` 等。
    * 存储历史搜索记录 (最近 20 条)。

## 6. 开发环境要求
* **Node.js**: >= 18.0.0
* **环境变量**: 根目录必须创建 `.env` 文件存储 `VITE_AI_API_KEY`。