(() => {
  const config = window.THAYER_CREATIONS_SUPABASE || {};
  const client = window.supabase && config.url && config.anonKey
    ? window.supabase.createClient(config.url, config.anonKey)
    : null;
  const $ = (selector) => document.querySelector(selector);
  const storageKey = 'thayer-bingo-game-v1';
  const adminPanel = $('#admin-panel');
  const adminButton = $('#admin-open');
  const loginDialog = $('#login-dialog');
  const cardForm = $('#card-form');
  const nameInput = $('#card-name');
  const squaresInput = $('#card-squares');
  const formStatus = $('#form-status');
  const loadStatus = $('#load-status');
  const storageStatus = $('#storage-status');
  const cardList = $('#card-list');
  const gamePanel = $('#game-panel');
  const board = $('#board');
  const newGameButton = $('#new-game');
  const shuffleButton = $('#shuffle-game');
  let cards = [];
  let isAdmin = false;
  let adminUserId = null;
  let editingId = null;
  let game = null;
  let loadVersion = 0;
  let authVersion = 0;
  let restored = false;

  function setStatus(element, message, error = false) {
    element.textContent = message;
    element.dataset.error = String(error);
  }

  function readSquares() {
    return squaresInput.value.split(/\r?\n/).map((square) => square.trim()).filter(Boolean);
  }

  function updateCount() {
    const count = readSquares().length;
    $('#square-count').textContent = `${count} ${count === 1 ? 'square' : 'squares'}. At least 25 are needed to publish.`;
  }

  function resetForm() {
    cardForm.reset();
    editingId = null;
    $('#admin-heading').textContent = 'Create a card';
    $('#cancel-edit').hidden = true;
    updateCount();
    setStatus(formStatus, '');
  }

  function saveGame() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(game));
      setStatus(storageStatus, '');
    } catch (error) {
      setStatus(storageStatus, 'This browser could not save your game. Your marks may be lost when you leave.', true);
    }
  }

  function restoreGame() {
    let saved;
    try {
      const value = localStorage.getItem(storageKey);
      if (!value) return;
      saved = JSON.parse(value);
    } catch (error) {
      setStatus(storageStatus, 'Could not read the saved bingo game on this device.', true);
      return;
    }
    if (!saved || typeof saved.cardId !== 'string' || !Array.isArray(saved.squares) ||
        saved.squares.length !== 24 || !saved.squares.every((square) => typeof square === 'string' && square.trim()) ||
        (saved.center !== undefined && (typeof saved.center !== 'string' || !saved.center.trim())) ||
        (saved.centerMarked !== undefined && typeof saved.centerMarked !== 'boolean') ||
        !Array.isArray(saved.marked) || saved.marked.length !== 24 ||
        !saved.marked.every((marked) => typeof marked === 'boolean')) {
      setStatus(storageStatus, 'The saved bingo game is invalid. Choose a card to start a new game.', true);
      return;
    }
    if (cards.some((card) => card.id === saved.cardId && card.published)) game = saved;
  }

  function isFreeCenter() {
    return game.center === undefined || game.center.trim().toLowerCase() === 'free';
  }

  function completesLine(index) {
    const row = Math.floor(index / 5);
    const column = index % 5;
    const positions = [0, 1, 2, 3, 4];
    const isMarked = (position) => position === 12
      ? isFreeCenter() || game.centerMarked === true
      : game.marked[position > 12 ? position - 1 : position];
    return positions.every((position) => isMarked(row * 5 + position)) ||
      positions.every((position) => isMarked(position * 5 + column)) ||
      (row === column && positions.every((position) => isMarked(position * 6))) ||
      (row + column === 4 && positions.every((position) => isMarked((position + 1) * 4)));
  }

  function renderGame() {
    const card = game && cards.find((item) => item.id === game.cardId && item.published);
    gamePanel.hidden = !card;
    board.replaceChildren();
    if (!card) return;
    $('#game-title').textContent = card.name;
    let squareIndex = 0;
    for (let index = 0; index < 25; index += 1) {
      const isCenter = index === 12;
      if (isCenter && isFreeCenter()) {
        const free = document.createElement('span');
        free.className = 'square free';
        free.textContent = game.center === undefined ? 'FREE' : game.center;
        free.setAttribute('aria-label', `${free.textContent} (free space)`);
        board.append(free);
        continue;
      }
      const currentIndex = isCenter ? -1 : squareIndex++;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'square';
      button.textContent = isCenter ? game.center : game.squares[currentIndex];
      button.setAttribute('aria-pressed', String(isCenter ? game.centerMarked === true : game.marked[currentIndex]));
      button.addEventListener('click', () => {
        const marked = isCenter ? !game.centerMarked : !game.marked[currentIndex];
        if (isCenter) game.centerMarked = marked;
        else game.marked[currentIndex] = marked;
        button.setAttribute('aria-pressed', String(marked));
        saveGame();
        if (marked && completesLine(index)) window.alert('Bingo!');
      });
      board.append(button);
    }
  }

  function shuffle(items) {
    for (let index = items.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [items[index], items[other]] = [items[other], items[index]];
    }
  }

  function startGame(card) {
    if (card.squares.length < 25) {
      setStatus(loadStatus, 'This card needs at least 25 squares before a new game can start. Ask an administrator to add another square.', true);
      return;
    }
    if (game && (game.marked.some(Boolean) || (!isFreeCenter() && game.centerMarked)) &&
        !window.confirm('Start a new card? Your current marks will be replaced.')) return;
    const shuffled = card.squares.slice(1);
    shuffle(shuffled);
    game = { cardId: card.id, center: card.squares[0], centerMarked: false, squares: shuffled.slice(0, 24), marked: Array(24).fill(false) };
    setStatus(loadStatus, '');
    saveGame();
    renderGame();
    gamePanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function actionButton(text, callback, className = 'secondary') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = text;
    button.addEventListener('click', callback);
    return button;
  }

  function renderCards() {
    cardList.replaceChildren();
    cards.forEach((card) => {
      const item = document.createElement('article');
      item.className = 'card-item';
      const title = document.createElement('h3');
      title.textContent = card.name;
      const info = document.createElement('p');
      info.textContent = `${card.squares.length} squares${card.published ? (card.squares.length < 25 ? ' · Needs 25 to play' : '') : ' · Draft'}`;
      const actions = document.createElement('div');
      actions.className = 'actions';
      if (card.published) actions.append(actionButton('Play', () => startGame(card), ''));
      if (isAdmin) {
        actions.append(actionButton('Edit', () => {
          editingId = card.id;
          nameInput.value = card.name;
          squaresInput.value = card.squares.join('\n');
          $('#admin-heading').textContent = 'Edit card';
          $('#cancel-edit').hidden = false;
          updateCount();
          setStatus(formStatus, `Editing “${card.name}”.`);
          adminPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
          nameInput.focus({ preventScroll: true });
        }));
        actions.append(actionButton('Delete', () => { void deleteCard(card); }, 'secondary danger'));
      }
      item.append(title, info, actions);
      cardList.append(item);
    });
  }

  async function loadCards() {
    const version = ++loadVersion;
    if (!client) {
      setStatus(loadStatus, 'Supabase is not configured. Add the project URL and public key to supabase-config.js.', true);
      return;
    }
    setStatus(loadStatus, 'Loading cards…');
    try {
      const { data, error } = await client.from('bingo_cards')
        .select('id, name, squares, published').order('name');
      if (version !== loadVersion) return;
      if (error) throw error;
      cards = data;
      if (!restored) {
        restoreGame();
        restored = true;
      }
      renderCards();
      renderGame();
      setStatus(loadStatus, cards.length ? '' : 'No cards yet. Project admins can sign in to create one.');
    } catch (error) {
      if (version === loadVersion) setStatus(loadStatus, `Could not load cards: ${error.message || 'Network error'}`, true);
    }
  }

  async function verifySession(session) {
    const version = ++authVersion;
    ++loadVersion;
    isAdmin = false;
    adminUserId = null;
    adminPanel.hidden = true;
    adminButton.textContent = 'Admin sign in';
    resetForm();
    cards = cards.filter((card) => card.published);
    renderCards();
    renderGame();
    if (session && client) {
      try {
        const { data, error } = await client.rpc('is_project_admin');
        if (version !== authVersion) return;
        if (error) throw error;
        if (!data) {
          setStatus($('#login-status'), 'This account is not on the project administrator list.', true);
          if (!loginDialog.open) loginDialog.showModal();
        } else {
          isAdmin = true;
          adminUserId = session.user.id;
          adminPanel.hidden = false;
          $('#admin-account').textContent = session.user.email || '';
          adminButton.textContent = 'Manage cards';
          if (loginDialog.open) loginDialog.close();
          $('#login-form').reset();
          setStatus($('#login-status'), '');
        }
      } catch (error) {
        if (version !== authVersion) return;
        setStatus($('#login-status'), `Could not verify admin access: ${error.message || 'Network error'}`, true);
        if (!loginDialog.open) loginDialog.showModal();
      }
    }
    if (version === authVersion) await loadCards();
  }

  async function deleteCard(card) {
    if (!isAdmin || !client || !window.confirm(`Delete “${card.name}”? This cannot be undone.`)) return;
    try {
      const { error } = await client.from('bingo_cards').delete().eq('id', card.id);
      if (error) throw error;
      if (editingId === card.id) resetForm();
      await loadCards();
      setStatus(formStatus, 'Card deleted.');
    } catch (error) {
      setStatus(formStatus, `Could not delete card: ${error.message || 'Network error'}`, true);
    }
  }

  cardForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!client || !isAdmin) {
      setStatus(formStatus, 'Sign in as a project administrator before saving cards.', true);
      return;
    }
    const name = nameInput.value.trim();
    const squares = readSquares();
    const published = event.submitter === $('#publish');
    if (!name) {
      setStatus(formStatus, 'Enter a card name.', true);
      return;
    }
    if (published && squares.length < 25) {
      setStatus(formStatus, 'A published card needs at least 25 squares. Save it as a draft for now.', true);
      return;
    }
    const saveButtons = [$('#save-draft'), $('#publish')];
    saveButtons.forEach((button) => { button.disabled = true; });
    setStatus(formStatus, 'Saving card…');
    try {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError) throw userError;
      if (!userData.user) throw new Error('Your session expired. Sign in again.');
      const values = { name, squares, published };
      const request = editingId
        ? client.from('bingo_cards').update(values).eq('id', editingId)
        : client.from('bingo_cards').insert({ ...values, created_by: userData.user.id });
      const { error } = await request.select('id').single();
      if (error) throw error;
      resetForm();
      await loadCards();
      setStatus(formStatus, published ? 'Card published.' : 'Draft saved.');
    } catch (error) {
      setStatus(formStatus, `Could not save card: ${error.message || 'Network error'}`, true);
    } finally {
      saveButtons.forEach((button) => { button.disabled = false; });
    }
  });

  squaresInput.addEventListener('input', updateCount);
  $('#cancel-edit').addEventListener('click', resetForm);
  $('#print-button').addEventListener('click', () => {
    window.print();
  });
  function startCurrentGame() {
    const card = game && cards.find((item) => item.id === game.cardId && item.published);
    if (card) startGame(card);
  }

  let holdTimer = null;
  let holdTriggered = false;
  let heldKey = null;
  function beginHold() {
    window.clearTimeout(holdTimer);
    holdTriggered = false;
    holdTimer = window.setTimeout(() => {
      holdTriggered = true;
      shuffleButton.hidden = false;
    }, 1000);
  }
  function cancelHold() {
    window.clearTimeout(holdTimer);
    holdTimer = null;
  }

  newGameButton.addEventListener('pointerdown', (event) => {
    if (event.isPrimary && event.button === 0) beginHold();
  });
  newGameButton.addEventListener('pointerup', cancelHold);
  newGameButton.addEventListener('pointercancel', cancelHold);
  newGameButton.addEventListener('pointerleave', cancelHold);
  newGameButton.addEventListener('contextmenu', (event) => event.preventDefault());
  newGameButton.addEventListener('keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (event.repeat || heldKey) return;
    heldKey = event.key;
    beginHold();
  });
  newGameButton.addEventListener('keyup', (event) => {
    if (event.key !== heldKey) return;
    event.preventDefault();
    heldKey = null;
    cancelHold();
    if (!holdTriggered) startCurrentGame();
    holdTriggered = false;
  });
  newGameButton.addEventListener('blur', () => {
    heldKey = null;
    cancelHold();
  });
  newGameButton.addEventListener('click', () => {
    if (holdTriggered) {
      holdTriggered = false;
      return;
    }
    startCurrentGame();
  });
  shuffleButton.addEventListener('click', () => {
    if (!game) return;
    const squares = game.squares.map((square, index) => ({ square, marked: game.marked[index] }));
    shuffle(squares);
    game.squares = squares.map((item) => item.square);
    game.marked = squares.map((item) => item.marked);
    saveGame();
    renderGame();
  });
  adminButton.addEventListener('click', () => {
    if (isAdmin) {
      adminPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      setStatus($('#login-status'), client ? '' : 'Supabase is not configured.', !client);
      loginDialog.showModal();
    }
  });
  $('#login-close').addEventListener('click', () => loginDialog.close());
  $('#login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!client) {
      setStatus($('#login-status'), 'Supabase is not configured.', true);
      return;
    }
    $('#login-submit').disabled = true;
    setStatus($('#login-status'), 'Signing in…');
    try {
      const { error } = await client.auth.signInWithPassword({
        email: $('#login-email').value.trim(),
        password: $('#login-password').value
      });
      if (error) throw error;
    } catch (error) {
      setStatus($('#login-status'), `Sign-in failed: ${error.message || 'Network error'}`, true);
    } finally {
      $('#login-submit').disabled = false;
    }
  });
  $('#admin-signout').addEventListener('click', async () => {
    if (!client) return;
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
    } catch (error) {
      setStatus(formStatus, `Could not sign out: ${error.message || 'Network error'}`, true);
    }
  });

  if (client) {
    client.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') return;
      if (event === 'SIGNED_IN' && isAdmin && session && session.user.id === adminUserId) return;
      window.setTimeout(() => { void verifySession(session); }, 0);
    });
  } else {
    void loadCards();
  }
})();
