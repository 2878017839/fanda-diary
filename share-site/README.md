# 饭搭日记只读分享站

仅部署本目录中的 server.mjs、package.json 和 worker/index.js。请勿把本地记账 HTML、密钥文本或备份上传。

Node.js 24 方式使用内置 SQLite，无需 npm 安装。进程环境变量 PUBLISH_HASH 填入本地绑定工具生成的 64 位十六进制摘要。DATA_DIR 为持久数据目录，默认 data。执行 node server.mjs 后由同机 HTTPS 反向代理转发至 127.0.0.1:8787。PORT 可以修改端口。请勿记录请求体和认证头，勿缓存接口，按需在网关限制访问频率。

Worker 方式的入口为 worker/index.js，需绑定 BUCKET 对象存储和 PUBLISH_HASH 环境变量。两种方式使用同一套接口。

每板块只保留最新密文，更新时整份替换。SQLite snapshots 的 id 是板块路径，proof 是读取凭据摘要，cipher 为 12 字节随机 IV 后接 AES-GCM 密文与标签。单个对象最大 8 MiB。备份和恢复 SQLite 时先停止服务，复制完整持久目录。回滚数据库可能重新开放旧快照，恢复后应复核已停止的分享。

服务不提供列表和编辑界面。公开入口只能输入口令，板块 ID 来自链接井号之后的部分。管理请求单独核验发布密钥。更新发布密钥会改变板块 ID，请先停止原分享。

