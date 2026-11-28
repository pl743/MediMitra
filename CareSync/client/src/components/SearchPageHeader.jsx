export function SearchPageHeader({ eyebrow, title, description, icon: Icon }) {
  return (
    <div className="cs-search-header">
      <div className="cs-search-header-copy">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="cs-search-header-title">{title}</h1>
        <p className="cs-search-header-desc">{description}</p>
      </div>
      <span className="cs-search-header-icon">
        <Icon aria-hidden="true" size={27} strokeWidth={1.8} />
      </span>
    </div>
  );
}

export function SearchBox({ label, value, onChange, onSubmit, placeholder, buttonLabel = 'Search' }) {
  return (
    <form className="cs-search-box" onSubmit={onSubmit}>
      <label className="sr-only" htmlFor="catalog-search">{label}</label>
      <input
        autoComplete="off"
        className="form-control cs-search-box-input"
        id="catalog-search"
        onChange={onChange}
        placeholder={placeholder}
        type="search"
        value={value}
      />
      <button className="btn-primary cs-search-box-btn" type="submit">{buttonLabel}</button>
    </form>
  );
}
