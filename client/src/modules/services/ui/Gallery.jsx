const dimensionsBySource = {
  '/images/projects/house-01.webp': [1024, 680],
  '/images/projects/house-02.webp': [1200, 741],
  '/images/projects/house-03.webp': [900, 600],
  '/images/projects/house-04.webp': [800, 480],
  '/images/projects/house-05.webp': [580, 414],
  '/images/projects/house-06.webp': [520, 343],
}

export default function Gallery({ items = [] }) {
  return (
    <section className="services-gallery" aria-labelledby="services-gallery-title">
      <h2 id="services-gallery-title">Фотогалерея</h2>
      {items.length > 0 ? (
        <>
          <p className="services-gallery-intro">Фотографии домов из предоставленных материалов.</p>
          <div className="services-gallery-grid">
            {items.map(({ id, src, alt }) => {
              const [width, height] = dimensionsBySource[src] ?? []

              return (
                <figure className="services-gallery-item" key={id}>
                  <img src={src} alt={alt} width={width} height={height} loading="lazy" decoding="async" />
                  <figcaption className="services-gallery-caption">{alt}</figcaption>
                </figure>
              )
            })}
          </div>
        </>
      ) : (
        <p className="services-gallery-intro">Фотографии недоступны.</p>
      )}
    </section>
  )
}
