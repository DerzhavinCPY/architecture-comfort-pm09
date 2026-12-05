export default function ServiceList({ services = [] }) {
  if (services.length === 0) {
    return <p>Информация об услугах недоступна.</p>
  }

  return (
    <div className="services-list">
      {services.map(({ id, title, intro, details }, index) => {
        const number = index + 1
        const sectionId = `services-item-${number}`
        const titleId = `${sectionId}-title`

        return (
          <article className="services-item" id={sectionId} key={id} aria-labelledby={titleId}>
            <span className="services-item-number" aria-hidden="true">{number}</span>
            <div className="services-item-body">
              <h2 id={titleId}>{title}</h2>
              <p className="services-item-intro">{intro}</p>
              {details.length > 0 && (
                <ul className="services-item-details">
                  {details.map((detail, detailIndex) => <li key={detailIndex}>{detail}</li>)}
                </ul>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
}
