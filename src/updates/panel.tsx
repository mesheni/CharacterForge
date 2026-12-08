import { version as APP_VERSION } from '../../package.json'
import type { Updater } from './use-updater'

const percent = (value:number) => Math.round(value * 100) + '%'
const megabytes = (bytes:number) => bytes > 0 ? (bytes / 1024 / 1024).toFixed(1) + ' МБ' : ''

export function UpdatePanel({ updater }: { updater:Updater }) {
  if (!updater.supported || updater.phase === 'unsupported') return null
  const { phase } = updater
  const installLabel = updater.mode === 'apk' || updater.mode === 'deb' ? 'Открыть установщик' : 'Установить и перезапустить'
  return <section className="update-panel" aria-labelledby="updates-title">
    <div className="update-head">
      <strong id="updates-title">Обновления</strong>
      <span>Версия {APP_VERSION}</span>
    </div>
    {phase === 'checking' && <p className="field-note" role="status">Проверяем обновления…</p>}
    {phase === 'idle' && <>
      <p className="field-note">{updater.message || 'Проверьте, не вышла ли новая версия.'}</p>
      <div className="update-actions"><button type="button" className="secondary" onClick={updater.check}>Проверить обновления</button></div>
    </>}
    {phase === 'current' && <>
      <p className="field-note">У вас последняя версия. <button type="button" className="link-button" onClick={updater.check}>Проверить ещё раз</button></p>
    </>}
    {phase === 'available' && <>
      <p className="field-note"><strong>Доступна версия {updater.version}</strong>{megabytes(updater.size) && <> · {megabytes(updater.size)}</>}</p>
      <div className="update-actions">
        <button type="button" className="primary" onClick={updater.download}>Скачать обновление</button>
        <button type="button" className="secondary" onClick={updater.postpone}>Позже</button>
      </div>
    </>}
    {phase === 'downloading' && <>
      <div className="update-progress" role="status"><span style={{ width: percent(updater.progress) }}/></div>
      <p className="field-note">Скачиваем обновление… {percent(updater.progress)}</p>
      {updater.mode !== 'apk' && <div className="update-actions"><button type="button" className="secondary" onClick={updater.cancel}>Отменить</button></div>}
    </>}
    {phase === 'ready' && <>
      <p className="field-note"><strong>Версия {updater.version} готова к установке.</strong> Перед установкой CharacterForge сохранит текущего персонажа.</p>
      <div className="update-actions">
        <button type="button" className="primary" onClick={updater.install}>{installLabel}</button>
        <button type="button" className="secondary" onClick={updater.postpone}>Позже</button>
      </div>
      {(updater.mode === 'portable' || updater.mode === 'appimage') && <label className="update-check">
        <input type="checkbox" checked={updater.autoInstall} onChange={event => updater.setAutoInstall(event.target.checked)}/>
        Устанавливать при закрытии приложения
      </label>}
      {updater.message && <p className="warning" role="alert">{updater.message}</p>}
    </>}
    {phase === 'installing' && <p className="field-note" role="status">Запускаем установку…</p>}
    {phase === 'manual' && <>
      <p className="warning" role="status">{updater.message || 'Открыт установщик. Завершите установку в системном окне.'}</p>
      <div className="update-actions"><button type="button" className="secondary" onClick={updater.check}>Проверить снова</button></div>
    </>}
    {phase === 'error' && <>
      <p className="warning" role="alert">{updater.message}</p>
      <div className="update-actions"><button type="button" className="secondary" onClick={updater.check}>Повторить</button></div>
    </>}
    <label className="update-check">
      <input type="checkbox" checked={updater.autoDownload} onChange={event => updater.setAutoDownload(event.target.checked)}/>
      Скачивать обновления автоматически
    </label>
  </section>
}
