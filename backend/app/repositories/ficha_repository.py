from typing import List, Optional

from sqlalchemy import func
from sqlmodel import Session, select

from app.models.aprendiz import Aprendiz
from app.models.ficha import Ficha
from app.models.ficha_instructor import FichaInstructor
from app.schemas.ficha import FichaCreate, FichaUpdate


class FichaRepository:

    @staticmethod
    def crear(
        session: Session,
        ficha: FichaCreate
    ) -> Ficha:

        db_ficha = Ficha(
            **ficha.model_dump()
        )

        session.add(db_ficha)
        session.commit()
        session.refresh(db_ficha)

        return db_ficha

    @staticmethod
    def buscar(
        session: Session,
        ficha_id: int
    ) -> Optional[Ficha]:

        return session.get(
            Ficha,
            ficha_id
        )

    @staticmethod
    def buscar_por_numero(
        session: Session,
        numero_ficha: str
    ) -> Optional[Ficha]:

        statement = select(Ficha).where(
            Ficha.numero_ficha == numero_ficha
        )

        return session.exec(statement).first()

    @staticmethod
    def listar(
        session: Session,
        offset: int = 0,
        limit: int = 100,
        solo_activas: bool = False,
    ) -> List[Ficha]:

        statement = select(Ficha)
        if solo_activas:
            statement = statement.where(Ficha.activo == True)  # noqa: E712
        statement = (
            statement
            .order_by(Ficha.numero_ficha)
            .offset(offset)
            .limit(limit)
        )

        return session.exec(statement).all()

    @staticmethod
    def actualizar(
        session: Session,
        ficha_id: int,
        ficha_update: FichaUpdate
    ) -> Optional[Ficha]:

        db_ficha = session.get(
            Ficha,
            ficha_id
        )

        if not db_ficha:
            return None

        update_data = ficha_update.model_dump(
            exclude_unset=True
        )

        for key, value in update_data.items():
            if key == "activo" and value is None:
                continue
            setattr(db_ficha, key, value)

        session.add(db_ficha)
        session.commit()
        session.refresh(db_ficha)

        return db_ficha

    @staticmethod
    def tiene_dependencias(session: Session, ficha_id: int) -> bool:
        """True si la ficha tiene aprendices o asignaciones de instructores
        (y por tanto posibles evaluaciones). En ese caso no se puede borrar."""
        n_aprendices = session.exec(
            select(func.count()).select_from(Aprendiz).where(Aprendiz.id_ficha == ficha_id)
        ).one()
        if n_aprendices:
            return True
        n_asignaciones = session.exec(
            select(func.count())
            .select_from(FichaInstructor)
            .where(FichaInstructor.id_ficha == ficha_id)
        ).one()
        return bool(n_asignaciones)

    @staticmethod
    def cambiar_estado(session: Session, ficha_id: int, activo: bool) -> Optional[Ficha]:
        db_ficha = session.get(Ficha, ficha_id)
        if not db_ficha:
            return None
        db_ficha.activo = activo
        session.add(db_ficha)
        session.commit()
        session.refresh(db_ficha)
        return db_ficha

    @staticmethod
    def eliminar(
        session: Session,
        ficha_id: int
    ) -> bool:

        db_ficha = session.get(
            Ficha,
            ficha_id
        )

        if not db_ficha:
            return False

        session.delete(db_ficha)
        session.commit()

        return True
