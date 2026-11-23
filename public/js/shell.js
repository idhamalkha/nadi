/* NADI app shell: icon rail collapse on desktop, drawer on phones. Shared by perawat.html and dokter.html. */
(function () {
  var shell = document.querySelector('.app-shell');
  var sidebar = document.getElementById('app-sidebar');
  if (!shell || !sidebar) return;

  var toggle = document.getElementById('nav-toggle');
  var collapse = document.getElementById('nav-collapse');
  var scrim = document.getElementById('shell-scrim');
  var phone = window.matchMedia('(max-width: 900px)');
  var KEY = 'nadi_nav_collapsed';

  sidebar.querySelectorAll('svg').forEach(function (icon) {
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('focusable', 'false');
  });

  sidebar.querySelectorAll('.nav-item').forEach(function (item) {
    var label = item.querySelector('.nav-item-content') || item;
    item.dataset.label = label.textContent.replace(/\s+/g, ' ').trim();
  });

  function setCollapsed(on, remember) {
    shell.classList.toggle('is-collapsed', on);
    if (collapse) {
      collapse.setAttribute('aria-expanded', String(!on));
      collapse.setAttribute('aria-label', on ? 'Bentangkan menu' : 'Ciutkan menu');
    }
    if (remember) {
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
    }
  }

  function isOpen() {
    return shell.classList.contains('is-nav-open');
  }

  function setOpen(on, restoreFocus) {
    shell.classList.toggle('is-nav-open', on);
    if (toggle) toggle.setAttribute('aria-expanded', String(on));
    if (on) {
      requestAnimationFrame(function () {
        var first = sidebar.querySelector('.nav-item');
        if (first) first.focus();
      });
    } else if (restoreFocus && toggle) {
      toggle.focus();
    }
  }

  if (collapse) {
    collapse.addEventListener('click', function () {
      setCollapsed(!shell.classList.contains('is-collapsed'), true);
    });
  }
  if (toggle) toggle.addEventListener('click', function () { setOpen(!isOpen(), true); });
  if (scrim) scrim.addEventListener('click', function () { setOpen(false, true); });

  sidebar.addEventListener('click', function (event) {
    if (phone.matches && event.target.closest('.nav-item')) setOpen(false, false);
  });

  document.addEventListener('keydown', function (event) {
    if (!isOpen()) return;
    if (event.key === 'Escape') {
      setOpen(false, true);
      return;
    }
    if (event.key !== 'Tab') return;
    var stops = Array.prototype.filter.call(
      sidebar.querySelectorAll('a[href], button:not([disabled])'),
      function (el) { return el.getClientRects().length > 0; }
    );
    if (!stops.length) return;
    var first = stops[0];
    var last = stops[stops.length - 1];
    var active = document.activeElement;
    if (!sidebar.contains(active)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  });

  phone.addEventListener('change', function () {
    if (isOpen()) setOpen(false, false);
  });

  var userMenu = document.getElementById('user-menu');
  var userTrigger = document.getElementById('user-menu-trigger');
  var userPanel = document.getElementById('user-menu-panel');
  var logout = document.getElementById('logout-button');

  function setUserMenu(on, restoreFocus) {
    if (!userTrigger || !userPanel) return;
    userPanel.hidden = !on;
    userTrigger.setAttribute('aria-expanded', String(on));
    if (on && logout) logout.focus();
    else if (restoreFocus) userTrigger.focus();
  }

  if (userTrigger && userPanel) {
    userTrigger.addEventListener('click', function () {
      setUserMenu(userPanel.hidden, false);
    });
    document.addEventListener('click', function (event) {
      if (!userPanel.hidden && !userMenu.contains(event.target)) setUserMenu(false, false);
    });
    userMenu.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !userPanel.hidden) {
        event.stopPropagation();
        setUserMenu(false, true);
      }
    });
  }

  if (userPanel) {
    userPanel.addEventListener('click', function (event) {
      if (event.target.closest('.user-menu-item-plain')) setUserMenu(false, false);
    });
  }

  var nameEl = document.getElementById('user-display');
  var roleEl = document.querySelector('.user-menu-role');
  var profilNama = document.getElementById('profil-nama');
  var profilPeran = document.getElementById('profil-peran');
  if (profilNama && nameEl) profilNama.value = nameEl.textContent.trim();
  if (profilPeran && roleEl) profilPeran.value = roleEl.textContent.trim();

  var prefCiut = document.getElementById('pref-ciut');
  if (prefCiut) {
    prefCiut.addEventListener('change', function () {
      setCollapsed(prefCiut.checked, true);
    });
    if (collapse) {
      collapse.addEventListener('click', function () {
        prefCiut.checked = shell.classList.contains('is-collapsed');
      });
    }
  }

  if (logout) {
    logout.addEventListener('click', function () {
      if (window.API && typeof API.clearAuth === 'function') API.clearAuth();
      window.location.href = '/';
    });
  }

  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  setCollapsed(saved === '1', false);
  if (prefCiut) prefCiut.checked = saved === '1';
})();
