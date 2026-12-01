import path from 'node:path';

const label = value => value.replace(/[\[\]|]/g, '\\$&');
const target = value => value.replaceAll('\\', '/').replaceAll(' ', '%20').replaceAll('(', '%28').replaceAll(')', '%29');

export function renderProjectIndex(projects, root) {
  const rows = projects.map(project => {
    const relative = path.relative(root, project.path);
    const inside = !relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
    const location = inside ? `../${relative ? target(relative) + '/' : ''}README.md` : target(project.path);
    return `| ${project.id} | [${label(project.name)}](${location}) | [摘要](../${target(project.log)}) |`;
  });
  return ['# 项目索引', '', '<!-- 由 projects/registry.json 生成；运行 npm run index，请勿手改表格。 -->', '',
    '登记仅保存路径和状态入口，不代表资料已读取、任务已接管或代码已经审查。', '',
    '| ID | 项目与原路径 | 状态入口 |', '|---|---|---|', ...rows, '',
    '开工先读对应摘要顶部，再按任务链接读取交接或原项目日志。登记项目时只编辑 registry.json，再生成本表。', ''].join('\n');
}
