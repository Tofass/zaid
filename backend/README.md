# EL-ZA Tours API (Django)

Сервер партнёрской платформы: вход и заявки партнёров, каталог с ценами, брони, ссылка организатору, ваучеры, Points, рефералы, поддержка и админка.

## Запуск локально

Нужны Python 3.12+ и PostgreSQL 16.

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
createdb elzatours            # или свой DATABASE_URL
export DJANGO_DEBUG=1
.venv/bin/python manage.py migrate
.venv/bin/python manage.py load_geo            # курорты, категории, районы и 401 отель Алании
.venv/bin/python manage.py load_sample_tours   # 12 туров-ПРИМЕРОВ (is_sample), удалить: --remove
.venv/bin/python manage.py createsuperuser
.venv/bin/python manage.py runserver 8000
```

Админка: http://localhost:8000/admin. Тесты: `.venv/bin/python manage.py test tests`.

## Как это работает

| Что | Где |
|---|---|
| Партнёр регистрируется → статус `pending`, цены не видит | `accounts/api.py` |
| Админ одобряет (действие «Одобрить партнёров») → партнёру уходит письмо | `accounts/admin.py` |
| Цена партнёра = net-цена оффера + наценка самого точного правила (партнёр → оффер → все) | `catalog/pricing.py` |
| Бронь фиксирует цену (снапшот), Points списываются в той же транзакции | `bookings/services.py` |
| Статус брони и статус оплаты — два отдельных автомата; меняются только через `move()` с историей и аудитом | `bookings/services.py` |
| Админ → действие «Ссылка организатору (WhatsApp)» → организатор открывает `/o/<token>`, жмёт «Подтвердить» или «Отклонить» без логина | `bookings/pages.py` |
| После подтверждения выпускается ваучер; QR ведёт на `/v/<token>`, где видно, действителен ли он | `bookings/pages.py` |
| Тур проведён → пригласителю Points (% от маржи, холд N дней); отмена возвращает списанные Points; возврат денег сторнирует начисление | `bookings/services.py` |
| Настройки (процент Points, холд, срок жизни, лимит списания, срок ссылки) меняются в админке | `catalog.Setting` |

Партнёрский API никогда не отдаёт организатора, net-цены и наценку. Чужая бронь отвечает 404.

Переменные окружения для сервера — в `.env.example`.
