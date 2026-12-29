# 学习站

个人学习网站：算法教程（每页自带动画演示）/ 雅思背单词 / 编程笔记 / 资料收藏。纯静态文件，不需要服务器，放在 GitHub Pages 上免费托管。

## 一、第一次发布（只做一次）

1. 打开 https://github.com 注册账号（自己注册、自己设密码）。
2. 右上角「+」→「New repository」：
   - Repository name 填 **`你的用户名.github.io`**（例如用户名是 abc，就填 `abc.github.io`），这样网址最短。
   - 选 **Public**（免费版 GitHub Pages 只支持公开仓库），其他不用勾，点「Create repository」。
3. 在新仓库页面点「uploading an existing file」（或「Add file → Upload files」），
   把 `D:\study-site` 里的**所有文件和文件夹**（`index.html`、`assets`、`content`、`.nojekyll`、`README.md`）一起拖进去，点「Commit changes」。
4. 仓库「Settings → Pages」：Source 选「Deploy from a branch」，Branch 选 `main` / `/(root)`，点 Save。
5. 等 1~2 分钟，打开 `https://你的用户名.github.io/`，手机、家里、外面都用这一个网址。

> 如果仓库名不是 `用户名.github.io`（比如叫 `study`），网址就是 `https://用户名.github.io/study/`。

## 二、以后怎么加内容

所有内容都在 `content` 文件夹里，用 Markdown 写：

| 文件 | 对应页面 |
|---|---|
| `content/algo/*.md` | 算法教程，一个算法一个文件（动画就在页面里） |
| `content/algorithm.md` | 算法速查笔记、算法思维导图 |
| `content/words.md` | 雅思「词库」（表格里一行一个词，`## 标题` 是一本词书） |
| `content/ielts.md` | 雅思「备考」（每个 `## 标题` 是一张卡片） |
| `content/programming.md` | 编程 |
| `content/links.md` | 资料的分类和网址收藏（每个 `## 标题` 是一个分类） |
| `content/site.json` | 网站标题、科目列表 |

**在网页上直接改（电脑、手机都行）：**

1. 打开网站某个科目，点右上角「✎ 编辑」→ 跳到 GitHub 的在线编辑器（第一次要登录 GitHub）。
2. 改完点右上角「Commit changes」保存。
3. 约 1 分钟后刷新网站就能看到。

### 常用写法

```text
## 新的一节                      ← 二级标题 = 目录里的一项、导图的一个分支
### 小节                         ← 三级标题
- 列表项
- [ ] 待办     - [x] 已完成
**加粗**   ==高亮==   `代码`
[链接名字](https://example.com)
> [!TIP] 提示框标题                ← 也可用 [!NOTE] [!WARN]
> 提示内容
| 表头1 | 表头2 |
|---|---|
| 内容 | 内容 |
```

代码块：三个反引号加语言名，例如 ```` ```python ````。

### 插入算法动画

````text
```viz
quick
data: 6,3,9,1,7,2
```
````

可用的名字：`bubble` 冒泡、`quick` 快排、`merge` 归并、`binary` 二分（可加 `target: 23`）、`bfs`、`dfs`、`lcs` 最长公共子序列（可加 `a: ABC` 和 `b: AC`）；其他算法的写法照 `content/algo` 里对应文件抄。

### 插入思维导图

````text
```mindmap
- 中心主题
  - 分支一
    - 细节
  - 分支二
```
````

另外算法、编程、资料页和雅思「备考」里都有「思维导图」，会用标题自动生成。

### 上传资料（PDF、Word、Excel、图片、音频）

在「资料」页，每个分类下面都有「上传文件」，电脑上也可以把文件直接拖进去。上传完点文件名就在网页里打开。

- **没连云端时**：文件只存在这台设备的浏览器里，清浏览器数据会一起清掉。
- **连接云端**：在 GitHub 建一个**私有**仓库 `study-files`，生成一个只能读写它的令牌，粘贴到资料页。步骤和链接都在「连接云端」里。每台设备粘贴一次，之后上传的文件各设备都能看。
- 令牌最长一年到期，到期后按同样步骤再生成一个。令牌只存在本机浏览器，不要写进网站文件。
- 单个文件不超过 40 MB。旧版 `.doc` 要先另存为 `.docx`；PPT 先导出成 PDF。
- 在网页上删除后，私有仓库的提交历史里还留有旧版本。
- 预览组件在 `assets/vendor`，由 `.github/workflows/vendor.yml` 下载固定版本，要升级就改那个文件里的版本号。

### 新增一个科目

1. 在 `content` 里新建一个 `.md` 文件（GitHub 上「Add file → Create new file」，文件名写 `content/math.md`）。
2. 编辑 `content/site.json`，在 `subjects` 里照着加一行：
   `{ "id": "math", "name": "数学", "file": "math.md", "badge": "数", "desc": "一句话介绍" }`
   （注意上一行末尾要有英文逗号）。

## 三、注意

- 免费版仓库是公开的：知道网址的人能看到内容（页面已设置不被搜索引擎收录）。不要放密码、身份证号、公司资料。
- 直接双击 `index.html` 打不开笔记（浏览器限制），用发布后的网址看。
- 网站不依赖任何外部 CDN，国内网络也能正常加载。
