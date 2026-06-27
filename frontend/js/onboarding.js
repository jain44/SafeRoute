const contacts = [];

// Step navigation
function showStep(id) {
  document.getElementById('step-name').classList.add('hidden');
  document.getElementById('step-contacts').classList.add('hidden');
  document.getElementById(id).classList.remove('hidden');
}

// Step 1 → Step 2
document.getElementById('btn-name-next').addEventListener('click', () => {
  const name = document.getElementById('input-name').value.trim();
  const phone = document.getElementById('input-phone').value.trim();
  if (!name) { showToast('Please enter your name'); return; }
  if (!phone) { showToast('Please enter your phone number'); return; }
  Storage.set('user_temp', { name, phone });
  showStep('step-contacts');
});

// Add contact
document.getElementById('btn-add-contact').addEventListener('click', () => {
  const name = document.getElementById('c-name').value.trim();
  const phone = document.getElementById('c-phone').value.trim();
  const isSos = document.getElementById('c-sos').checked;

  if (!name || !phone) { showToast('Enter name and phone for the contact'); return; }
  if (contacts.length >= 5) { showToast('Maximum 5 contacts allowed'); return; }

  const sosCount = contacts.filter(c => c.isSosContact).length;
  if (isSos && sosCount >= 3) { showToast('Maximum 3 SOS contacts allowed'); return; }

  contacts.push({ name, phone, isSosContact: isSos });
  document.getElementById('c-name').value = '';
  document.getElementById('c-phone').value = '';
  document.getElementById('c-sos').checked = false;
  renderContacts();
  showToast(`${name} added`);
});

function renderContacts() {
  const list = document.getElementById('contacts-list');
  list.innerHTML = '';

  contacts.forEach((c, i) => {
    const div = document.createElement('div');
    div.className = 'contact-item fade-in';
    div.innerHTML = `
      <div class="contact-avatar">${c.name[0].toUpperCase()}</div>
      <div class="contact-info">
        <div class="contact-name">${c.name}</div>
        <div class="contact-phone">${c.phone}</div>
      </div>
      ${c.isSosContact ? '<span class="contact-sos-badge">SOS</span>' : ''}
      <button onclick="removeContact(${i})" style="background:none;border:none;cursor:pointer;font-size:18px;color:var(--text-secondary);padding:4px">✕</button>
    `;
    list.appendChild(div);
  });

  const hint = document.getElementById('contacts-hint');
  const doneBtn = document.getElementById('btn-done');

  if (contacts.length >= 1) {
    hint.textContent = `${contacts.length} contact${contacts.length > 1 ? 's' : ''} added • ${contacts.filter(c=>c.isSosContact).length} SOS`;
    doneBtn.classList.remove('hidden');
  } else {
    hint.textContent = 'Add at least 1 contact to continue';
    doneBtn.classList.add('hidden');
  }
}

window.removeContact = function(i) {
  contacts.splice(i, 1);
  renderContacts();
};

// Done — save and go to home
document.getElementById('btn-done').addEventListener('click', () => {
  const temp = Storage.get('user_temp');
  if (!temp) { window.location.href = '/onboarding.html'; return; }

  const user = {
    ...temp,
    id: temp.phone.replace(/\D/g, ''), // use phone digits as userId
    contacts,
    city: 'chennai',
    createdAt: Date.now(),
  };

  Storage.set('user', user);
  showToast('You\'re all set! 🎉');
  setTimeout(() => { window.location.href = '/home.html'; }, 800);
});
