// Icono de estado. Al cambiar `k` o `firma`, se vuelve a montar y la palomita se dibuja de nuevo.
export default function Check({ k = 'none', firma = '', size = 30 }) {
  return (
    <span key={k + firma} className={`chk chk-${k}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <circle className="chk-ring" cx="12" cy="12" r="10.5" />
        {k === 'ok' && <path className="chk-mark" d="M7 12.4l3.3 3.3L17.2 8.8" />}
        {k === 'bad' && <path className="chk-mark" d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6" />}
        {k === 'warn' && <path className="chk-mark" d="M12 7v6.2M12 16.6v.4" />}
      </svg>
    </span>
  );
}
