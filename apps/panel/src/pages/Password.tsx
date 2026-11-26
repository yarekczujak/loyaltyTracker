import {usePanel} from '../context.ts';
import {Card, Field, FormError, FormNote, useForm} from '../ui.tsx';

/** the logged-in person's own password */
export function Password() {
  const {api} = usePanel();
  const form = useForm({currentPassword: '', newPassword: '', repeat: ''});
  const save = form.submit(async ({currentPassword, newPassword, repeat}) => {
    if (newPassword !== repeat) {
      throw new FormError('Nowe hasła się różnią');
    }
    await api.put('/panel/me/password', {currentPassword, newPassword});
    form.setValues({currentPassword: '', newPassword: '', repeat: ''});
  });
  return (
    <>
      <div className="page-head">
        <h1>Zmiana hasła</h1>
      </div>
      <form onSubmit={save}>
        <Card>
          <div className="grid">
            <Field label="Obecne hasło" type="password" required {...form.field('currentPassword')} />
            <Field label="Nowe hasło" type="password" required hint="co najmniej 8 znaków" {...form.field('newPassword')} />
            <Field label="Powtórz nowe hasło" type="password" required {...form.field('repeat')} />
          </div>
          <FormNote error={form.error} saved={form.saved} />
          <button type="submit">Zmień hasło</button>
        </Card>
      </form>
    </>
  );
}
