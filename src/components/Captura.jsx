export default function Captura({ id, titulo, ayuda, valor, onChange, onPaste, filas = 8, placeholder }) {
  const lineas = valor ? valor.split('\n').length : 0;
  return (
    <div className={`cap ${valor ? 'cap-lleno' : ''}`}>
      <div className="cap-top">
        <label htmlFor={id}>{titulo}</label>
        {valor ? (
          <button type="button" className="mini" onClick={() => onChange('')}>Borrar</button>
        ) : null}
      </div>
      <textarea
        id={id}
        rows={filas}
        spellCheck={false}
        value={valor}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onPaste={onPaste}
      />
      <p className="cap-pie">{valor ? `${lineas} ${lineas === 1 ? 'línea capturada' : 'líneas capturadas'}` : ayuda}</p>
    </div>
  );
}
