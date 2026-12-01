"""Con PostgreSQL real: el reinicio se niega sobre una base que no es sara_demo y no
cambia nada. También la guardia SQL, sola. Usa la base de pruebas."""
import psycopg
import pytest

from sara.interfaces.reiniciar_demo import GUARDIA_SQL, BaseNoPermitida, reiniciar

pytestmark = pytest.mark.integracion


def _estado(con):
    return con.execute("""SELECT (SELECT count(*) FROM ingesta_marca),
                                 (SELECT count(*) FROM activo),
                                 (SELECT last_value FROM caso_numero_seq)""").fetchone()


def test_sobre_otra_base_real_no_borra_nada(conectar_pg):
    nombre = "prueba-guardia-reinicio"
    with conectar_pg(autocommit=True) as con:
        con.execute("INSERT INTO ingesta_marca (nombre, orden) VALUES (%s, '[1]') "
                    "ON CONFLICT (nombre) DO NOTHING", (nombre,))
        try:
            antes = _estado(con)
            with pytest.raises(BaseNoPermitida):
                reiniciar(con)
            with pytest.raises(psycopg.errors.RaiseException, match="reinicio rechazado"):
                con.execute(GUARDIA_SQL)
            assert _estado(con) == antes and antes[0] >= 1
        finally:
            con.execute("DELETE FROM ingesta_marca WHERE nombre = %s", (nombre,))
