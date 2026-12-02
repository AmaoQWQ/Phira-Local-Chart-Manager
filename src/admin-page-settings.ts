function clientConnectionMarkup(): string {
  return String.raw`<div class="panel">
<div class="panel-head"><h2>Phira-Pro 接入</h2><small>自定义 API 地址</small></div>
<div class="panel-body">
<p class="muted">在 Phira-Pro 的「设置 → 通用 → API 地址」填写下方地址，保存并彻底重启后即可直连，无需 DNS 改写。地址需包含 https:// 和实际端口，不要追加 /admin 或 /api。</p>
<label style="margin-top:16px">API 地址<input id="clientApiUrl" type="url" readonly spellcheck="false" placeholder="打开设置后加载"></label>
<p class="help" id="clientApiHint" role="status" aria-live="polite"></p>
<div class="form-actions"><button type="button" class="ghost" id="copyClientApi" disabled>复制 API 地址</button></div>
<p class="help">登录仍使用 Phira 玩家账号；面板账号仅用于管理服务。实例需已启用、谱面已上架，并允许对应 Phira UID 查看。</p>
<p class="help">Phira-Pro 当前成绩上传固定使用 api.phira.pro，不受 API 地址设置影响；私有谱面可正常浏览、下载与本地游玩。</p>
</div></div>`;
}

export function settingsMarkup(): string {
  return String.raw`<section data-page="settings" hidden><div class="heading"><div><h1>连接与设置</h1></div></div><div class="settings-layout">${clientConnectionMarkup()}<div class="panel"><div class="panel-head"><h2>管理连接</h2><small>账号与会话</small></div><div class="panel-body"><form id="connectForm" hidden><label>管理令牌<input id="token" type="password" autocomplete="off" spellcheck="false" placeholder="输入管理令牌" required></label><label class="check" style="margin-top:16px"><input id="rememberToken" type="checkbox"> 在此浏览器记住令牌</label><p class="help">未勾选时只在当前标签页会话中保存。共享设备使用后请清除连接。</p><div class="form-actions"><button id="forgetToken" type="button" class="ghost">清除连接</button><button type="submit" class="primary">连接并加载</button></div></form><p class="muted" id="accountDetails"></p><div class="panel panel-body"><h3>我的权限</h3><p class="help" id="myPermissions"></p><p class="help" id="myExtraGrants" style="white-space:pre-wrap"></p></div><form id="passwordForm" class="auth-form" style="margin-top:22px"><label>当前密码<input name="currentPassword" type="password" autocomplete="current-password" required maxlength="128"></label><label>新密码<input name="password" type="password" autocomplete="new-password" required minlength="10" maxlength="128"></label><label>确认新密码<input name="confirmPassword" type="password" autocomplete="new-password" required minlength="10" maxlength="128"></label><button class="primary" type="submit">修改密码并退出所有会话</button></form></div></div><div class="panel danger-zone"><div class="panel-head"><h2>批量清理</h2><small id="cleanupInstance">当前实例</small></div><div class="panel-body"><p class="muted">删除谱面会同时移除其本地资源与成绩。操作前会列出影响数量并要求确认。</p><label style="margin-top:20px">按标签删除<select id="deleteTag"><option value="">选择标签</option></select></label><div class="form-actions"><button class="danger" id="deleteByTag">删除此标签的谱面</button><button class="danger ghost" id="deleteAll">清空当前实例谱面</button></div></div></div></div></section>
`;
}
