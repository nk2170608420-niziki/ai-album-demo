# AI 修图成片相册演示

用同一组照片比较气泡出现时机、缩略图加载速度和新增成片的扫光方式。网页包含 96 张本地示例照片和扫光素材，无需后端或安装前端依赖。

## 在另一台电脑上继续开发

使用有权访问此私有仓库的 GitHub 账号克隆项目，在 Codex 中打开克隆后的 `ai-album-demo` 文件夹。若已克隆，先检查本地改动，再用 `git pull --ff-only` 同步最新提交。

```sh
git clone https://github.com/nk2170608420-niziki/ai-album-demo.git
cd ai-album-demo
python -m http.server 5187 --bind 127.0.0.1
```

浏览器访问 `http://127.0.0.1:5187/`。若系统使用 `python3` 或 `py`，替换命令中的 `python` 即可。也可以直接打开 `index.html` 预览。

## 常用演示

将下列参数加在本地网址末尾。切换演示设置会重播，直接切换相册里的标签会保留已扫光记录。

| 演示内容 | 参数 |
| --- | --- |
| 按录屏节奏加载，最多等 1 秒合并扫光 | `?mode=B&trigger=3&interval=1000&speed=3` |
| 每次只加载两张缩略图 | `?speed=4` |
| 最新成片延迟 12 秒 | `?speed=5` |
| 上滑半张后选择气泡指向的照片 | `?position=50` |
| 复现气泡遮挡顶部菜单 | `?menu=1&scene=0` |
| 对比停滑后气泡避让菜单的效果 | `?menu=2&scene=1` |

顶部菜单对比页会定格以便讲解。正常演示中，触碰气泡外的相册区域会立即收起气泡，无操作时 3 秒后收起。加载速度为模拟值。

## 导出与部署

运行 `python pack.py` 生成单文件离线版 `相册体验版.html`。部署时，将 `index.html`、`album.css`、`album.js` 和整个 `assets/` 文件夹放在同一目录，确保 `index.html` 位于部署包根目录。请勿上传整个开发目录。

示例照片来源和扫光帧信息见 `SOURCES.txt`。原始录屏未打包，运行与导出均使用 `assets/sweep.png`。
