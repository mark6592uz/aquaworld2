const API = 'https://ofw.cjl.temporary.site/aquaworld-community/index.php';
const PROFILE = 'aquaworld-community-profile-v1';
const $ = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function communityPanel({modal, snapshot, visit, toast}) {
  let account, period = 'all', sequence = 0;
  try { account = JSON.parse(localStorage.getItem(PROFILE) ?? 'null'); } catch {}
  const request = async (action, options = {}) => {
    const url = new URL(API);
    url.searchParams.set('action', action);
    for (const [key, value] of Object.entries(options.query ?? {})) url.searchParams.set(key, value);
    const headers = {'Accept': 'application/json'};
    if (options.body) {
      headers['Content-Type'] = 'application/json';
      if (account?.key) headers['X-Aquaworld-Key'] = account.key;
    }
    const response = await fetch(url, {
      method: options.body ? 'POST' : 'GET', headers, credentials: 'omit',
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(10000),
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error ?? 'Community is unavailable.');
    return data;
  };

  function bind(id, callback) {
    const button = $(id);
    if (!button) return;
    button.onclick = async () => {
      button.disabled = true;
      try { await callback(); }
      catch (error) {
        if ($('community-notice')) $('community-notice').textContent = error.message;
      } finally { button.disabled = false; }
    };
  }

  async function rankings() {
    const requestId = ++sequence;
    const list = $('community-list');
    if (!list) return;
    $('community-all').setAttribute('aria-pressed', String(period === 'all'));
    $('community-weekly').setAttribute('aria-pressed', String(period === 'weekly'));
    list.textContent = 'Loading rankingsâ€¦';
    try {
      const {players, weekEnds} = await request('rankings', {query: {period}});
      if (requestId !== sequence || list !== $('community-list')) return;
      $('community-reset').textContent = period === 'weekly'
        ? 'Resets ' + new Date(weekEnds).toLocaleString()
        : '';
      if (!players.length) {
        list.textContent = 'No scores yet. Join Community and claim your first daily care XP.';
        return;
      }
      list.innerHTML = players.map(player =>
        '<li><div><strong>' + escape(player.name) + '</strong><small>' +
        Number(player.xp).toLocaleString() + ' XP</small></div>' +
        (Number(player.has_tank) ? '<button type="button" class="blue-btn" id="community-visit-' +
          Number(player.id) + '" aria-label="Visit ' + escape(player.name) +
          '\'s tank">Visit tank</button>' : '') + '</li>'
      ).join('');
      for (const player of players) {
        if (!Number(player.has_tank)) continue;
        bind('community-visit-' + Number(player.id), async () => {
          const id = Number(player.id);
          const result = account?.key
            ? await request('visit', {body: {id}})
            : await request('tank', {query: {id}});
          await visit(result);
          if (result.xp) toast('+' + result.xp + ' Community XP');
        });
      }
    } catch (error) {
      if (requestId === sequence && list === $('community-list')) {
        list.textContent = 'Rankings are unavailable. Tap a ranking tab to retry.';
      }
    }
  }

  function open(notice = '') {
    const profile = account?.key
      ? '<p>Playing as <strong>' + escape(account.name) + '</strong></p>' +
        '<div class="community-actions"><button class="blue-btn" id="community-care">Claim daily care XP</button>' +
        '<button class="blue-btn" id="community-publish">Share this tank</button>' +
        '<button class="blue-btn" id="community-unpublish">Unshare my tank</button></div>'
      : '<label for="community-name">Display name</label>' +
        '<div class="community-actions"><input id="community-name" maxlength="24" autocomplete="nickname">' +
        '<button class="blue-btn" id="community-join">Join Community</button></div>';
    modal('Community', '<div class="community-panel">' + profile +
      '<p class="tip">Community XP comes from daily care, sharing a tank, and visiting other players. ' +
      'Your display name appears in the rankings after earning XP. Your tank is shared only when you choose to share it.</p>' +
      '<p id="community-notice" role="status">' + escape(notice) + '</p>' +
      '<div class="community-actions" role="group" aria-label="Ranking period">' +
      '<button id="community-all" class="blue-btn" aria-pressed="false">Top 50</button>' +
      '<button id="community-weekly" class="blue-btn" aria-pressed="false">Weekly XP</button></div>' +
      '<p id="community-reset" class="tip"></p><ol id="community-list" class="community-rankings"></ol></div>');
    bind('community-join', async () => {
      const name = $('community-name').value.trim();
      if (!name) throw Error('Enter a display name.');
      account = await request('join', {body: {name}});
      try { localStorage.setItem(PROFILE, JSON.stringify(account)); }
      catch { open('Profile created for this session. Browser storage is unavailable.'); return; }
      open('Profile created.');
    });
    bind('community-care', async () => {
      const {xp} = await request('care', {body: {}});
      open(xp ? '+' + xp + ' Community XP' : 'You already claimed todayâ€™s care XP.');
    });
    bind('community-publish', async () => {
      const {xp} = await request('publish', {body: snapshot()});
      open('Tank shared.' + (xp ? ' +' + xp + ' Community XP' : ''));
    });
    bind('community-unpublish', async () => {
      await request('unpublish', {body: {}});
      open('Your tank is no longer shared.');
    });
    $('community-all').onclick = () => { period = 'all'; rankings(); };
    $('community-weekly').onclick = () => { period = 'weekly'; rankings(); };
    rankings();
  }
  return {open};
}
