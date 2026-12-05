import { Component } from 'react';
import { Link } from 'react-router-dom';

export default class PageErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="container app-status" role="alert">
          <p className="eyebrow">Не удалось открыть страницу</p>
          <h1>Страница не загрузилась</h1>
          <p>Проверьте подключение и перезагрузите страницу. Также можно выбрать другой раздел в меню.</p>
          <button type="button" className="button button--primary" onClick={() => window.location.reload()}>Перезагрузить страницу <span aria-hidden="true">↻</span></button>
          {this.props.showHomeLink && <Link className="app-status__link" to="/">На главную</Link>}
        </div>
      );
    }
    return this.props.children;
  }
}
