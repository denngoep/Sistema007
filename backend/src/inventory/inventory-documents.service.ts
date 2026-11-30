import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Prisma } from '../generated/prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { InventoryPrivateDocumentStore } from './inventory-private-document.store';
import {
  createInventoryMovementPdf,
  createInventoryOperationPdf,
  type InventoryMovementReceiptSnapshot,
} from './inventory-movement-pdf';
import { createInventoryReceiptPdf } from './inventory-receipt-pdf';

type UploadedDocument = {
  buffer: Buffer;
  mimetype: string;
  size: number;
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_MIME = new Set(['application/pdf', 'image/png', 'image/jpeg']);

type DocumentStatus =
  | 'DISPONIBLE'
  | 'PENDIENTE_GENERACION'
  | 'ARCHIVO_NO_DISPONIBLE'
  | 'ERROR_INTEGRIDAD';

@Injectable()
export class InventoryDocumentsService {
  private readonly integrityCache = new Map<
    string,
    { state: DocumentStatus; expiresAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly store: InventoryPrivateDocumentStore,
  ) {}

  private async documentStatus(
    document: {
      id: number;
      claveAlmacenamiento: string;
      sha256: string;
      tamano: number;
    },
    root: string,
  ): Promise<DocumentStatus> {
    const key = `${root}:${document.id}:${document.sha256}:${document.tamano}`;
    const cached = this.integrityCache.get(key);

    if (cached && cached.expiresAt > Date.now()) return cached.state;

    let state: DocumentStatus;

    if (!/^[0-9a-f-]{36}\.(pdf|png|jpg)$/.test(document.claveAlmacenamiento)) {
      state = 'ERROR_INTEGRIDAD';
    } else {
      try {
        const bytes = await readFile(
          resolve(root, document.claveAlmacenamiento),
        );

        state =
          bytes.length === document.tamano &&
          createHash('sha256').update(bytes).digest('hex') === document.sha256
            ? 'DISPONIBLE'
            : 'ERROR_INTEGRIDAD';
      } catch {
        state = 'ARCHIVO_NO_DISPONIBLE';
      }
    }

    // Evita releer cada archivo en cada paginación, sin ocultar cambios de almacenamiento.
    this.integrityCache.set(key, {
      state,
      expiresAt: Date.now() + 60_000,
    });

    return state;
  }

  private assertEnabled() {
    if (process.env.INVENTORY_DOCUMENTS_ENABLED !== 'true') {
      throw new ServiceUnavailableException(
        'La gestión documental de inventario estará disponible cuando se aplique la migración autorizada',
      );
    }
  }

  isEnabled() {
    return process.env.INVENTORY_DOCUMENTS_ENABLED === 'true';
  }

  private validateFile(file: UploadedDocument) {
    if (!file?.buffer?.length || file.size !== file.buffer.length) {
      throw new BadRequestException('Debes adjuntar un archivo válido');
    }

    if (file.size > MAX_FILE_BYTES) {
      throw new BadRequestException('El archivo no puede superar 10 MB');
    }

    if (!ACCEPTED_MIME.has(file.mimetype)) {
      throw new BadRequestException(
        'Solo se permiten archivos PDF, PNG o JPEG',
      );
    }

    const bytes = file.buffer;

    const isPdf = bytes.subarray(0, 5).toString('ascii') === '%PDF-';

    const isPng = bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

    const mimeMatchesContent =
      (file.mimetype === 'application/pdf' && isPdf) ||
      (file.mimetype === 'image/png' && isPng) ||
      (file.mimetype === 'image/jpeg' && isJpeg);

    if (!mimeMatchesContent) {
      throw new BadRequestException(
        'El tipo declarado no corresponde al contenido del archivo',
      );
    }
  }

  private async movementSnapshot(
    client: Prisma.TransactionClient | PrismaService,
    id: number,
  ): Promise<InventoryMovementReceiptSnapshot> {
    const movement = await client.movimientoInventario.findUnique({
      where: { id },
      include: {
        lote: { include: { productoInventario: true } },
        usuario: { select: { nombre: true } },
        bodegaOrigen: { include: { sede: true } },
        bodegaDestino: { include: { sede: true } },
      },
    });

    if (!movement) {
      throw new NotFoundException('El movimiento de inventario no existe');
    }

    if (movement.tipo === 'DISPENSACION') {
      throw new ConflictException(
        'La dispensación ya tiene su comprobante propio',
      );
    }

    return {
      numero: `MOV-${String(movement.id).padStart(8, '0')}`,
      tipo: movement.tipo,
      fecha: new Intl.DateTimeFormat('es-CO', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'America/Bogota',
      }).format(movement.fechaMovimiento),
      sedeOrigen: movement.bodegaOrigen?.sede.nombre,
      bodegaOrigen: movement.bodegaOrigen?.nombre,
      sedeDestino: movement.bodegaDestino?.sede.nombre,
      bodegaDestino: movement.bodegaDestino?.nombre,
      producto: movement.lote.productoInventario.descripcion,
      codigoInterno:
        movement.lote.productoInventario.codigoInterno ?? 'No registrado',
      lote: movement.lote.numeroLote,
      vencimiento: new Intl.DateTimeFormat('es-CO', {
        dateStyle: 'medium',
        timeZone: 'America/Bogota',
      }).format(movement.lote.fechaVencimiento),
      cantidad: movement.cantidad,
      responsable: movement.usuario.nombre,
      motivo: movement.motivo,
      referencia: movement.referencia,
    };
  }

  async createMovementReceipt(movimientoId: number, usuarioId: number) {
    this.assertEnabled();

    const existing = await this.prisma.documentoMovimientoInventario.findFirst({
      where: {
        movimientoInventarioId: movimientoId,
        proposito: 'COMPROBANTE',
      },
      orderBy: { version: 'desc' },
    });

    if (existing) {
      return {
        documentoId: existing.documentoInventarioId,
        existente: true,
      };
    }

    const snapshot = await this.movementSnapshot(this.prisma, movimientoId);
    const bytes = await createInventoryMovementPdf(snapshot);
    const stored = await this.store.put(bytes, 'application/pdf');

    try {
      const document = await this.prisma.$transaction(async (tx) => {
        const created = await tx.documentoInventario.create({
          data: {
            ...stored,
            creadoPorId: usuarioId,
            versionPlantilla: 'inventario-v1',
          },
        });

        await tx.documentoMovimientoInventario.create({
          data: {
            movimientoInventarioId: movimientoId,
            documentoInventarioId: created.id,
            proposito: 'COMPROBANTE',
            version: 1,
            datosComprobante: snapshot,
            registradoPorId: usuarioId,
          },
        });

        return created;
      });

      return {
        documentoId: document.id,
        existente: false,
      };
    } catch (error) {
      // El archivo previo queda inaccesible si falla la transacción; nunca se vincula parcialmente.
      if (
        error instanceof Error &&
        error.message.includes('Unique constraint')
      ) {
        const current =
          await this.prisma.documentoMovimientoInventario.findFirst({
            where: {
              movimientoInventarioId: movimientoId,
              proposito: 'COMPROBANTE',
            },
          });

        if (current) {
          return {
            documentoId: current.documentoInventarioId,
            existente: true,
          };
        }
      }

      throw error;
    }
  }

  /** Vincula el PDF al movimiento dentro de la transacción que lo confirma. */
  async persistAutomaticMovementReceipt(
    tx: Prisma.TransactionClient,
    movimientoId: number,
    usuarioId: number,
  ) {
    if (!this.isEnabled()) return;

    const movement = await tx.movimientoInventario.findUnique({
      where: { id: movimientoId },
      select: { tipo: true },
    });

    if (!movement || movement.tipo === 'DISPENSACION') return;

    const existing = await tx.documentoMovimientoInventario.findFirst({
      where: {
        movimientoInventarioId: movimientoId,
        proposito: 'COMPROBANTE',
      },
      select: { id: true },
    });

    if (existing) return;

    const snapshot = await this.movementSnapshot(tx, movimientoId);
    const bytes = await createInventoryMovementPdf(snapshot);
    const stored = await this.store.put(bytes, 'application/pdf');

    const document = await tx.documentoInventario.create({
      data: {
        ...stored,
        creadoPorId: usuarioId,
        versionPlantilla: 'inventario-v1',
      },
    });

    await tx.documentoMovimientoInventario.create({
      data: {
        movimientoInventarioId: movimientoId,
        documentoInventarioId: document.id,
        proposito: 'COMPROBANTE',
        version: 1,
        datosComprobante: snapshot,
        registradoPorId: usuarioId,
      },
    });
  }

  async persistAutomaticOperationReceipt(
    tx: Prisma.TransactionClient,
    movimientoIds: number[],
    usuarioId: number,
  ) {
    if (!this.isEnabled() || movimientoIds.length === 0) return;

    const existing = await tx.documentoMovimientoInventario.findFirst({
      where: {
        movimientoInventarioId: { in: movimientoIds },
        proposito: 'COMPROBANTE',
      },
    });

    if (existing) return;

    const snapshots = await Promise.all(
      movimientoIds.map((id) => this.movementSnapshot(tx, id)),
    );

    const bytes = await createInventoryOperationPdf(snapshots);
    const stored = await this.store.put(bytes, 'application/pdf');

    const document = await tx.documentoInventario.create({
      data: {
        ...stored,
        creadoPorId: usuarioId,
        versionPlantilla: 'inventario-operacion-v1',
      },
    });

    await tx.documentoMovimientoInventario.createMany({
      data: movimientoIds.map((movimientoInventarioId) => ({
        movimientoInventarioId,
        documentoInventarioId: document.id,
        proposito: 'COMPROBANTE',
        version: 1,
        datosComprobante: { movimientoIds },
        registradoPorId: usuarioId,
      })),
    });
  }

  async persistTechnicalReceiptRecord(
    tx: Prisma.TransactionClient,
    actaId: number,
    usuarioId: number,
  ) {
    if (!this.isEnabled()) return;

    const acta = await tx.actaRecepcion.findUnique({
      where: { id: actaId },
      include: {
        proveedor: true,
        sede: true,
        bodegaDestino: true,
        elaboradoPor: true,
        revisadoPor: true,
        detalles: { include: { producto: true } },
      },
    });

    if (!acta) {
      throw new NotFoundException('La recepción no existe');
    }

    const version =
      (await tx.documentoActaRecepcion.count({
        where: {
          actaRecepcionId: actaId,
          proposito: 'ACTA_TECNICA',
        },
      })) + 1;

    const bytes = await createInventoryReceiptPdf({
      numeroActa: acta.numeroActa,
      version,
      proveedor: acta.proveedor.razonSocial,
      factura: acta.numeroFactura,
      fechaRecepcion: new Intl.DateTimeFormat('es-CO', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'America/Bogota',
      }).format(acta.fechaRecepcion),
      sede: acta.sede.nombre,
      bodega: acta.bodegaDestino?.nombre,
      responsable: acta.revisadoPor?.nombre ?? acta.elaboradoPor.nombre,
      estado: acta.estado,
      observaciones: acta.observaciones,
      productos: acta.detalles.map((d) => ({
        codigo: d.producto.codigoInterno?.toString(),
        descripcion: d.producto.descripcion,
        lote: d.numeroLote,
        vencimiento: new Intl.DateTimeFormat('es-CO', {
          dateStyle: 'medium',
          timeZone: 'America/Bogota',
        }).format(d.fechaVencimiento),
        cantidad: d.cantidadRecibida,
        invima: d.estadoVerificacionInvima,
        resultado: d.resultadoVerificacion,
        temperatura: d.temperaturaRegistrada,
        humedad: d.humedadRegistrada,
        observaciones: d.observaciones,
      })),
    });

    const stored = await this.store.put(bytes, 'application/pdf');

    const document = await tx.documentoInventario.create({
      data: {
        ...stored,
        creadoPorId: usuarioId,
        versionPlantilla: 'acta-recepcion-v1',
      },
    });

    await tx.documentoActaRecepcion.create({
      data: {
        actaRecepcionId: actaId,
        documentoInventarioId: document.id,
        proposito: 'ACTA_TECNICA',
        version,
        registradoPorId: usuarioId,
      },
    });
  }

  async attachReceiptInvoice(
    actaRecepcionId: number,
    usuarioId: number,
    file: UploadedDocument,
  ) {
    this.assertEnabled();
    this.validateFile(file);

    const acta = await this.prisma.actaRecepcion.findUnique({
      where: { id: actaRecepcionId },
      select: { id: true },
    });

    if (!acta) {
      throw new NotFoundException('La recepción no existe');
    }

    const stored = await this.store.put(
      file.buffer,
      file.mimetype as 'application/pdf' | 'image/png' | 'image/jpeg',
    );

    return this.prisma.$transaction(async (tx) => {
      const version =
        (await tx.documentoActaRecepcion.count({
          where: {
            actaRecepcionId,
            proposito: 'FACTURA',
          },
        })) + 1;

      const document = await tx.documentoInventario.create({
        data: {
          ...stored,
          creadoPorId: usuarioId,
        },
      });

      return tx.documentoActaRecepcion.create({
        data: {
          actaRecepcionId,
          documentoInventarioId: document.id,
          proposito: 'FACTURA',
          version,
          registradoPorId: usuarioId,
        },
      });
    });
  }

  /**
   * Adjunta una evidencia privada a una corrección ya registrada. Cada carga
   * crea una versión inmutable; la referencia textual de la corrección se
   * conserva independientemente para no alterar el historial clínico-técnico.
   */
  async attachReceiptCorrectionSupport(
    correccionDetalleRecepcionId: number,
    usuarioId: number,
    file: UploadedDocument,
  ) {
    this.assertEnabled();
    this.validateFile(file);

    const correction = await this.prisma.correccionDetalleRecepcion.findUnique({
      where: { id: correccionDetalleRecepcionId },
      select: { id: true },
    });

    if (!correction) {
      throw new NotFoundException('La corrección de recepción no existe');
    }

    const stored = await this.store.put(
      file.buffer,
      file.mimetype as 'application/pdf' | 'image/png' | 'image/jpeg',
    );

    // El archivo no queda asociado si falla MySQL; el mantenimiento seguro
    // solo elimina candidatos huérfanos y nunca documentos vinculados.
    return this.prisma.$transaction(async (tx) => {
      const version =
        (await tx.documentoCorreccionDetalleRecepcion.count({
          where: {
            correccionDetalleRecepcionId,
            proposito: 'SOPORTE_CORRECCION',
          },
        })) + 1;

      const document = await tx.documentoInventario.create({
        data: {
          ...stored,
          creadoPorId: usuarioId,
        },
      });

      return tx.documentoCorreccionDetalleRecepcion.create({
        data: {
          correccionDetalleRecepcionId,
          documentoInventarioId: document.id,
          proposito: 'SOPORTE_CORRECCION',
          version,
          registradoPorId: usuarioId,
        },
        include: {
          documentoInventario: {
            select: {
              id: true,
              mime: true,
              tamano: true,
              creadoAt: true,
              sha256: true,
            },
          },
          registradoPor: {
            select: {
              nombre: true,
            },
          },
        },
      });
    });
  }

  async prepareAdjustmentSupport(file: UploadedDocument) {
    this.assertEnabled();
    this.validateFile(file);

    return this.store.put(
      file.buffer,
      file.mimetype as 'application/pdf' | 'image/png' | 'image/jpeg',
    );
  }

  async listMovementDocuments(movimientoId: number) {
    this.assertEnabled();

    return this.prisma.documentoMovimientoInventario.findMany({
      where: { movimientoInventarioId: movimientoId },
      include: {
        documentoInventario: {
          select: {
            id: true,
            mime: true,
            tamano: true,
            creadoAt: true,
            sha256: true,
          },
        },
        registradoPor: { select: { nombre: true } },
      },
      orderBy: [{ proposito: 'asc' }, { version: 'desc' }],
    });
  }

  /**
   * Índice de solo lectura para la consulta centralizada. No reconstruye ni
   * agrupa movimientos históricos: cada fila conserva el vínculo documental
   * que fue registrado al confirmar la operación original.
   */
  async listSupports(filters: {
    tipo?: string;
    desde?: string;
    hasta?: string;
    comprobante?: string;
    referencia?: string;
    bodegaId?: number;
    sedeId?: number;
    paciente?: string;
    tipoDocumento?: string;
    estadoDocumental?: string;
    page: number;
    limit: number;
  }) {
    this.assertEnabled();

    const desde = filters.desde
      ? new Date(`${filters.desde}T00:00:00.000-05:00`)
      : undefined;

    const hasta = filters.hasta
      ? new Date(`${filters.hasta}T23:59:59.999-05:00`)
      : undefined;

    if (
      (desde && Number.isNaN(desde.getTime())) ||
      (hasta && Number.isNaN(hasta.getTime()))
    ) {
      throw new BadRequestException('El rango de fechas no es válido');
    }

    const range =
      desde || hasta
        ? {
            ...(desde ? { gte: desde } : {}),
            ...(hasta ? { lte: hasta } : {}),
          }
        : undefined;

    const documentSelect = {
      id: true,
      claveAlmacenamiento: true,
      mime: true,
      tamano: true,
      sha256: true,
      creadoAt: true,
    } as const;

    const movements = await this.prisma.documentoMovimientoInventario.findMany({
      where: {
        proposito: 'COMPROBANTE',
        movimientoInventario: {
          ...(filters.tipo ? { tipo: filters.tipo as never } : {}),
          ...(range ? { fechaMovimiento: range } : {}),
          ...(filters.referencia
            ? { referencia: { contains: filters.referencia } }
            : {}),
          ...(filters.bodegaId
            ? {
                OR: [
                  { bodegaOrigenId: filters.bodegaId },
                  { bodegaDestinoId: filters.bodegaId },
                ],
              }
            : {}),
          ...(filters.sedeId
            ? {
                OR: [
                  { bodegaOrigen: { sedeId: filters.sedeId } },
                  { bodegaDestino: { sedeId: filters.sedeId } },
                ],
              }
            : {}),
        },
      },
      include: {
        documentoInventario: { select: documentSelect },
        movimientoInventario: {
          include: {
            bodegaOrigen: { include: { sede: true } },
            bodegaDestino: { include: { sede: true } },
            usuario: { select: { nombre: true } },
          },
        },
      },
      orderBy: { registradoAt: 'desc' },
    });

    const receiptDocuments = await this.prisma.documentoActaRecepcion.findMany({
      where: {
        ...(range ? { registradoAt: range } : {}),
        ...(filters.tipoDocumento ? { proposito: filters.tipoDocumento } : {}),
        actaRecepcion: {
          ...(filters.bodegaId ? { bodegaDestinoId: filters.bodegaId } : {}),
          ...(filters.sedeId ? { sedeId: filters.sedeId } : {}),
        },
      },
      include: {
        documentoInventario: { select: documentSelect },
        actaRecepcion: {
          include: {
            sede: true,
            bodegaDestino: true,
            elaboradoPor: { select: { nombre: true } },
          },
        },
      },
      orderBy: { registradoAt: 'desc' },
    });

    const correctionDocuments =
      await this.prisma.documentoCorreccionDetalleRecepcion.findMany({
        where: {
          ...(range ? { registradoAt: range } : {}),
          ...(filters.tipoDocumento
            ? { proposito: filters.tipoDocumento }
            : {}),
          correccionDetalleRecepcion: {
            detalleActaRecepcion: {
              actaRecepcion: {
                ...(filters.bodegaId
                  ? { bodegaDestinoId: filters.bodegaId }
                  : {}),
                ...(filters.sedeId ? { sedeId: filters.sedeId } : {}),
              },
            },
          },
        },
        include: {
          documentoInventario: { select: documentSelect },
          correccionDetalleRecepcion: {
            include: {
              responsable: { select: { nombre: true } },
              detalleActaRecepcion: {
                include: {
                  actaRecepcion: {
                    include: { sede: true, bodegaDestino: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { registradoAt: 'desc' },
      });

    const dispensationDocuments =
      await this.prisma.documentoDispensacion.findMany({
        where: {
          proposito: { in: ['COMPROBANTE', 'SOPORTE_FIRMADO'] },
          dispensacion: {
            estado: 'CONFIRMADA',
            ...(range ? { fechaDispensacion: range } : {}),
            ...(filters.bodegaId ? { bodegaId: filters.bodegaId } : {}),
            ...(filters.sedeId ? { bodega: { sedeId: filters.sedeId } } : {}),
            ...(filters.paciente
              ? { paciente: { numeroDocumento: filters.paciente } }
              : {}),
          },
        },
        include: {
          dispensacion: {
            include: {
              bodega: { include: { sede: true } },
              dispensadoPor: { select: { nombre: true } },
              paciente: { select: { numeroDocumento: true } },
              soportes: { select: { version: true, documentoFirmadoId: true } },
            },
          },
        },
        orderBy: { creadoAt: 'desc' },
      });

    const pendingMovements = await this.prisma.movimientoInventario.findMany({
      where: {
        tipo: { not: 'DISPENSACION' },
        documentos: { none: { proposito: 'COMPROBANTE' } },
        ...(filters.tipo ? { tipo: filters.tipo as never } : {}),
        ...(range ? { fechaMovimiento: range } : {}),
        ...(filters.referencia
          ? { referencia: { contains: filters.referencia } }
          : {}),
        ...(filters.bodegaId
          ? {
              OR: [
                { bodegaOrigenId: filters.bodegaId },
                { bodegaDestinoId: filters.bodegaId },
              ],
            }
          : {}),
        ...(filters.sedeId
          ? {
              OR: [
                { bodegaOrigen: { sedeId: filters.sedeId } },
                { bodegaDestino: { sedeId: filters.sedeId } },
              ],
            }
          : {}),
      },
      include: {
        bodegaOrigen: true,
        bodegaDestino: true,
        usuario: { select: { nombre: true } },
      },
      orderBy: { fechaMovimiento: 'desc' },
    });

    const pendingDispensations = await this.prisma.dispensacion.findMany({
      where: {
        estado: 'CONFIRMADA',
        documentos: { none: { proposito: 'COMPROBANTE' } },
        ...(range ? { fechaDispensacion: range } : {}),
        ...(filters.bodegaId ? { bodegaId: filters.bodegaId } : {}),
        ...(filters.sedeId ? { bodega: { sedeId: filters.sedeId } } : {}),
        ...(filters.paciente
          ? { paciente: { numeroDocumento: filters.paciente } }
          : {}),
      },
      include: {
        bodega: true,
        dispensadoPor: { select: { nombre: true } },
        paciente: { select: { numeroDocumento: true } },
      },
      orderBy: { fechaDispensacion: 'desc' },
    });

    const inventoryRoot = resolve(
      process.env.INVENTORY_DOCUMENT_ROOT || './private-inventory-documents',
    );

    const dispensationRoot = resolve(
      process.env.DISPENSATION_DOCUMENT_ROOT || './private-documents',
    );

    const movementRows = await Promise.all(
      movements.map(async (item) => ({
        id: item.documentoInventario.id,
        operationId: item.movimientoInventarioId,
        origen: 'INVENTARIO' as const,
        tipo: item.movimientoInventario.tipo,
        tipoDocumento: 'COMPROBANTE_MOVIMIENTO',
        numero: `MOV-${String(item.movimientoInventario.id).padStart(8, '0')}`,
        fecha: item.movimientoInventario.fechaMovimiento,
        referencia: item.movimientoInventario.referencia,
        bodegaOrigen: item.movimientoInventario.bodegaOrigen?.nombre ?? null,
        bodegaDestino: item.movimientoInventario.bodegaDestino?.nombre ?? null,
        sede:
          item.movimientoInventario.bodegaDestino?.sede.nombre ??
          item.movimientoInventario.bodegaOrigen?.sede.nombre ??
          null,
        responsable: item.movimientoInventario.usuario.nombre,
        mime: item.documentoInventario.mime,
        tamano: item.documentoInventario.tamano,
        sha256: item.documentoInventario.sha256,
        creadoAt: item.documentoInventario.creadoAt,
        version: item.version,
        estadoDocumental: await this.documentStatus(
          item.documentoInventario,
          inventoryRoot,
        ),
        downloadUrl: `/inventory/documents/${item.documentoInventario.id}/download`,
        generateUrl: null,
      })),
    );

    const receiptRows = await Promise.all(
      receiptDocuments.map(async (item) => ({
        id: item.documentoInventario.id,
        operationId: item.actaRecepcionId,
        origen: 'INVENTARIO' as const,
        tipo: 'RECEPCION',
        tipoDocumento: item.proposito,
        numero: item.actaRecepcion.numeroActa,
        fecha: item.actaRecepcion.fechaRecepcion,
        referencia: item.actaRecepcion.numeroFactura,
        bodegaOrigen: null,
        bodegaDestino: item.actaRecepcion.bodegaDestino?.nombre ?? null,
        sede: item.actaRecepcion.sede.nombre,
        responsable: item.actaRecepcion.elaboradoPor.nombre,
        mime: item.documentoInventario.mime,
        tamano: item.documentoInventario.tamano,
        sha256: item.documentoInventario.sha256,
        creadoAt: item.documentoInventario.creadoAt,
        version: item.version,
        estadoDocumental: await this.documentStatus(
          item.documentoInventario,
          inventoryRoot,
        ),
        downloadUrl: `/inventory/documents/${item.documentoInventario.id}/download`,
        generateUrl: null,
      })),
    );

    const correctionRows = await Promise.all(
      correctionDocuments.map(async (item) => ({
        id: item.documentoInventario.id,
        operationId: item.correccionDetalleRecepcionId,
        origen: 'INVENTARIO' as const,
        tipo: 'CORRECCION_RECEPCION',
        tipoDocumento: item.proposito,
        numero: `COR-${item.correccionDetalleRecepcionId}`,
        fecha: item.registradoAt,
        referencia: item.correccionDetalleRecepcion.referencia,
        bodegaOrigen: null,
        bodegaDestino:
          item.correccionDetalleRecepcion.detalleActaRecepcion.actaRecepcion
            .bodegaDestino?.nombre ?? null,
        sede: item.correccionDetalleRecepcion.detalleActaRecepcion.actaRecepcion
          .sede.nombre,
        responsable: item.correccionDetalleRecepcion.responsable.nombre,
        mime: item.documentoInventario.mime,
        tamano: item.documentoInventario.tamano,
        sha256: item.documentoInventario.sha256,
        creadoAt: item.documentoInventario.creadoAt,
        version: item.version,
        estadoDocumental: await this.documentStatus(
          item.documentoInventario,
          inventoryRoot,
        ),
        downloadUrl: `/inventory/documents/${item.documentoInventario.id}/download`,
        generateUrl: null,
      })),
    );

    const dispensationRows = await Promise.all(
      dispensationDocuments.map(async (item) => ({
        id: item.id,
        operationId: item.dispensacionId,
        origen: 'DISPENSACION' as const,
        tipo: 'DISPENSACION',
        tipoDocumento:
          item.proposito === 'COMPROBANTE'
            ? 'COMPROBANTE_DISPENSACION'
            : 'SOPORTE_FIRMADO',
        numero:
          item.dispensacion.numeroComprobante ??
          item.dispensacion.numeroDispensacion,
        fecha: item.dispensacion.fechaDispensacion,
        referencia: item.dispensacion.paciente.numeroDocumento,
        bodegaOrigen: null,
        bodegaDestino: item.dispensacion.bodega.nombre,
        sede: item.dispensacion.bodega.sede.nombre,
        responsable: item.dispensacion.dispensadoPor.nombre,
        mime: item.mime,
        tamano: item.tamano,
        sha256: item.sha256,
        creadoAt: item.creadoAt,
        version:
          item.proposito === 'SOPORTE_FIRMADO'
            ? (item.dispensacion.soportes.find(
                (support) => support.documentoFirmadoId === item.id,
              )?.version ?? 1)
            : 1,
        estadoDocumental: await this.documentStatus(item, dispensationRoot),
        downloadUrl: `/dispensations/${item.dispensacionId}/documents/${item.id}`,
        generateUrl: null,
      })),
    );

    const pendingRows = [
      ...pendingMovements.map((item) => ({
        id: null,
        operationId: item.id,
        origen: 'INVENTARIO' as const,
        tipo: item.tipo,
        tipoDocumento: 'COMPROBANTE_MOVIMIENTO',
        numero: `MOV-${String(item.id).padStart(8, '0')}`,
        fecha: item.fechaMovimiento,
        referencia: item.referencia,
        bodegaOrigen: item.bodegaOrigen?.nombre ?? null,
        bodegaDestino: item.bodegaDestino?.nombre ?? null,
        sede: null,
        responsable: item.usuario.nombre,
        mime: null,
        tamano: null,
        sha256: null,
        creadoAt: null,
        version: 0,
        estadoDocumental: 'PENDIENTE_GENERACION',
        downloadUrl: null,
        generateUrl: `/inventory/movements/${item.id}/receipt`,
      })),
      ...pendingDispensations.map((item) => ({
        id: null,
        operationId: item.id,
        origen: 'DISPENSACION' as const,
        tipo: 'DISPENSACION',
        tipoDocumento: 'COMPROBANTE_DISPENSACION',
        numero: item.numeroComprobante ?? item.numeroDispensacion,
        fecha: item.fechaDispensacion,
        referencia: item.paciente.numeroDocumento,
        bodegaOrigen: null,
        bodegaDestino: item.bodega.nombre,
        sede: null,
        responsable: item.dispensadoPor.nombre,
        mime: null,
        tamano: null,
        sha256: null,
        creadoAt: null,
        version: 0,
        estadoDocumental: 'PENDIENTE_GENERACION',
        downloadUrl: null,
        generateUrl: `/dispensations/${item.id}/receipt`,
      })),
    ];

    const all = [
      ...movementRows,
      ...receiptRows,
      ...correctionRows,
      ...dispensationRows,
      ...pendingRows,
    ].filter(
      (item) =>
        (!filters.tipo || item.tipo === filters.tipo) &&
        (!filters.comprobante || item.numero.includes(filters.comprobante)) &&
        (!filters.referencia ||
          item.referencia
            ?.toLowerCase()
            .includes(filters.referencia.toLowerCase())) &&
        (!filters.tipoDocumento ||
          item.tipoDocumento === filters.tipoDocumento) &&
        (!filters.estadoDocumental ||
          item.estadoDocumental === filters.estadoDocumental),
    );

    const unique = [
      ...new Map(
        all.map((item) => [
          `${item.origen}:${item.id ?? `pending-${item.operationId}`}`,
          item,
        ]),
      ).values(),
    ].sort((a, b) => b.fecha.getTime() - a.fecha.getTime());

    const total = unique.length;
    const offset = (filters.page - 1) * filters.limit;

    return {
      items: unique.slice(offset, offset + filters.limit),
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    };
  }

  async listReceiptDocuments(actaRecepcionId: number) {
    this.assertEnabled();

    return this.prisma.documentoActaRecepcion.findMany({
      where: { actaRecepcionId },
      include: {
        documentoInventario: {
          select: {
            id: true,
            mime: true,
            tamano: true,
            creadoAt: true,
            sha256: true,
          },
        },
        registradoPor: { select: { nombre: true } },
      },
      orderBy: [{ proposito: 'asc' }, { version: 'desc' }],
    });
  }

  async listReceiptCorrectionDocuments(correccionDetalleRecepcionId: number) {
    this.assertEnabled();

    return this.prisma.documentoCorreccionDetalleRecepcion.findMany({
      where: { correccionDetalleRecepcionId },
      include: {
        documentoInventario: {
          select: {
            id: true,
            mime: true,
            tamano: true,
            creadoAt: true,
            sha256: true,
          },
        },
        registradoPor: { select: { nombre: true } },
      },
      orderBy: [{ proposito: 'asc' }, { version: 'desc' }],
    });
  }

  async download(documentoId: number) {
    this.assertEnabled();

    const doc = await this.prisma.documentoInventario.findUnique({
      where: { id: documentoId },
    });

    if (!doc) {
      throw new NotFoundException('El documento no existe');
    }

    return {
      bytes: await this.store.get(doc),
      mime: doc.mime,
      filename: `Sistema007_inventario_${documentoId}.${doc.mime === 'application/pdf' ? 'pdf' : doc.mime === 'image/png' ? 'png' : 'jpg'}`,
      sha256: doc.sha256,
    };
  }

  /** Auditoría explícita; nunca borra archivos vinculados ni recientes. */
  async auditOrphanFiles(cleanup = false) {
    this.assertEnabled();

    const documents = await this.prisma.documentoInventario.findMany({
      select: { claveAlmacenamiento: true },
    });

    const candidates = await this.store.findUnlinkedCandidates(
      new Set(documents.map((document) => document.claveAlmacenamiento)),
      60 * 60 * 1000,
    );

    if (cleanup) {
      await Promise.all(
        candidates.map((candidate) => this.store.removeCandidate(candidate)),
      );
    }

    return {
      candidates,
      removed: cleanup ? candidates.length : 0,
    };
  }

  // Se expone para pruebas de integridad sin revelar contenido.
  static sha256(bytes: Buffer) {
    return createHash('sha256').update(bytes).digest('hex');
  }
}
