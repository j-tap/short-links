import { fileURLToPath } from 'url'
import { Sequelize } from 'sequelize'
import { defineLink } from './models.mjs'

// Путь считается от файла, а не от cwd: иначе в контейнере (WORKDIR /app)
// база оказывалась в /database.sqlite мимо тома, смонтированного в /app/database.sqlite,
// и пропадала при каждой пересборке
const db = new Sequelize({
    dialect: 'sqlite',
    storage: fileURLToPath(new URL('../database.sqlite', import.meta.url)),
    logging: false,
})

db.op = Sequelize.Op

const Link = defineLink(db)

/**
 * Создаёт таблицу, если её нет, и добавляет недостающие колонки.
 *
 * Не sync({ alter: true }): на SQLite он при каждом запуске пересоздаёт таблицу
 * целиком (копия в links_backup → DROP → CREATE → обратная копия) по разу на колонку
 * и без транзакции. Остановка контейнера посреди этого теряет ссылки.
 */
async function migrate () {
    await db.sync()

    const qi = db.getQueryInterface()
    const existing = await qi.describeTable(Link.getTableName())

    for (const [name, attribute] of Object.entries(Link.getAttributes())) {
        if (existing[attribute.field || name]) continue

        await qi.addColumn(Link.getTableName(), attribute.field || name, {
            type: attribute.type,
            allowNull: attribute.allowNull !== false,
            defaultValue: attribute.defaultValue,
        })
        console.log(`DB: added column ${name}`)
    }
}

const ready = migrate()
    .then(() => console.log('DB is ready'))

export {
    db,
    Link,
    ready,
}
