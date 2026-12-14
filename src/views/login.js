import { supabase } from '../lib/supabase.js';
import { h, errorMessage } from '../ui.js';

export function loginView(root) {
  let mode = 'login';
  const email = h('input', { type: 'email', required: true, autocomplete: 'email', placeholder: 'tu@email.com' });
  const password = h('input', { type: 'password', required: true, minLength: 6, autocomplete: 'current-password', placeholder: 'Mínimo 6 caracteres' });
  const msg = h('p', { class: 'form-msg', role: 'alert' });
  const submit = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Entrar');
  const switcher = h('button', { class: 'link-btn', type: 'button' });
  const title = h('h2', {});

  const paint = () => {
    title.textContent = mode === 'login' ? 'Entra en tu colección' : 'Crea tu cuenta';
    submit.textContent = mode === 'login' ? 'Entrar' : 'Crear cuenta';
    switcher.textContent = mode === 'login' ? '¿No tienes cuenta? Regístrate' : '¿Ya tienes cuenta? Entra';
    password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    msg.textContent = '';
  };
  switcher.onclick = () => { mode = mode === 'login' ? 'signup' : 'login'; paint(); };

  const form = h('form', {
    class: 'panel auth',
    onsubmit: async (e) => {
      e.preventDefault();
      submit.disabled = true;
      msg.textContent = '';
      try {
        if (mode === 'login') {
          const { error } = await supabase.auth.signInWithPassword({ email: email.value, password: password.value });
          if (error) throw error;
        } else {
          const { data, error } = await supabase.auth.signUp({
            email: email.value, password: password.value,
            options: { emailRedirectTo: location.origin + location.pathname },
          });
          if (error) throw error;
          if (!data.session) msg.textContent = 'Te hemos enviado un email. Ábrelo para confirmar la cuenta y luego entra.';
        }
      } catch (err) {
        msg.textContent = /Invalid login/i.test(err.message) ? 'Email o contraseña incorrectos.' : errorMessage(err);
      } finally {
        submit.disabled = false;
      }
    },
  },
  title,
  h('label', {}, 'Email', email),
  h('label', {}, 'Contraseña', password),
  submit, msg, switcher);

  paint();
  root.append(h('main', { class: 'center-screen login' },
    h('div', { class: 'login-hero' },
      h('h1', { class: 'brand brand-xl' }, 'Binder'),
      h('p', {}, 'Tus cartas ordenadas en binders, en cualquier idioma.')),
    form));
}
