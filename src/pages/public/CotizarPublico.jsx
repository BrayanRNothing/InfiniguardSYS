import React, { useState, useEffect, useCallback } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import toast from 'react-hot-toast';
import {
    FileText,
    User,
    Building2,
    Mail,
    Phone,
    MapPin,
    Plus,
    Trash2,
    Download,
    Eye,
    Edit3,
    ChevronDown,
    ChevronUp,
    CheckCircle2,
    RotateCcw,
    Sparkles,
    Calendar,
    Clock,
    DollarSign,
    Percent,
    ScrollText,
    ShieldCheck
} from 'lucide-react';
import { TERMINOS_GENERALES_DEFAULT } from '../../utils/terminosGenerales';
import logoInfiniguard from '../../assets/logoinfiniguardnew.png';
import {
    guardarCotizacionSimple,
    subirPDFCotizacion,
    obtenerProximoNumeroCotizacion
} from '../../utils/documentStorage';
import PDFPreviewer from '../../components/ui/PDFPreviewer';

const notasPorDefecto = (incluirIva) =>
    'Tiempo de ejecución: De 2 a 3 días hábiles por equipo.\n\n' +
    (incluirIva
        ? 'Impuestos: El precio indicado incluye el Impuesto al Valor Agregado (IVA).'
        : 'Impuestos: El precio indicado no incluye el Impuesto al Valor Agregado (IVA).');

const createInitialFormData = () => ({
    clienteNombre: '',
    clienteEmpresa: '',
    clienteEmail: '',
    clienteTelefono: '',
    clienteDireccion: '',
    titulo: '',
    descripcion: '',
    fecha: new Date().toISOString().split('T')[0],
    validez: '30',
    creadoPor: 'Fernando Zamarripa',
    notas: notasPorDefecto(true),
    moneda: 'MXN',
    incluirIva: true,
    impuesto: '16',
    descuento: '0',
    incluirTyc: true,
    terminosGenerales: TERMINOS_GENERALES_DEFAULT
});

// ---------- UI helpers (fuera del componente para no perder el foco al escribir) ----------
const baseInput =
    'w-full rounded-xl border border-slate-200/90 bg-white text-sm text-slate-800 placeholder:text-slate-400 outline-none transition-all hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15';
const inputCls = `${baseInput} pl-10 pr-3.5 py-3`;
const inputPlain = `${baseInput} px-3.5 py-3`;
const noSpin =
    '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none';

const THEME = {
    blue: {
        card: 'bg-blue-100/85',
        icon: 'bg-blue-600 text-white shadow-sm shadow-blue-600/20',
        pill: 'bg-blue-200/80 text-blue-800'
    },
    indigo: {
        card: 'bg-indigo-100/85',
        icon: 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20',
        pill: 'bg-indigo-200/80 text-indigo-800'
    },
    emerald: {
        card: 'bg-emerald-100/85',
        icon: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20',
        pill: 'bg-emerald-200/80 text-emerald-800'
    },
    amber: {
        card: 'bg-amber-100/85',
        icon: 'bg-amber-500 text-white shadow-sm shadow-amber-500/20',
        pill: 'bg-amber-200/80 text-amber-900'
    },
    violet: {
        card: 'bg-violet-100/85',
        icon: 'bg-violet-600 text-white shadow-sm shadow-violet-600/20',
        pill: 'bg-violet-200/80 text-violet-800'
    },
    rose: {
        card: 'bg-rose-100/85',
        icon: 'bg-rose-600 text-white shadow-sm shadow-rose-600/20',
        pill: 'bg-rose-200/80 text-rose-800'
    }
};

const Field = ({ label, required, icon: Icon, children }) => (
    <label className="block">
        {label && (
            <span className="block text-xs font-bold text-slate-600 mb-1.5">
                {label} {required && <span className="text-rose-500">*</span>}
            </span>
        )}
        <div className="relative">
            {Icon && (
                <Icon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
            )}
            {children}
        </div>
    </label>
);

const Section = ({ n, title, subtitle, icon: Icon, color = 'blue', action, children }) => {
    const t = THEME[color] || THEME.blue;
    return (
        <section className={`rounded-2xl p-5 flex flex-col gap-4 ${t.card}`}>
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${t.icon}`}>
                        <Icon className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${t.pill}`}>
                                Paso {n}
                            </span>
                            <h2 className="text-base font-extrabold text-slate-800 leading-tight">
                                {title}
                            </h2>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
                    </div>
                </div>
                {action}
            </div>
            <div className="flex flex-col gap-4">{children}</div>
        </section>
    );
};

const CotizarPublico = () => {
    const [loading, setLoading] = useState(false);
    const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null);
    const [previewQuotationNumber, setPreviewQuotationNumber] = useState('COT-XXXXXX');
    const [logoDims, setLogoDims] = useState({ w: 50, h: 18 });
    const [vistaMovil, setVistaMovil] = useState('form'); // 'form' | 'preview'
    const [cotizacionGuardada, setCotizacionGuardada] = useState(null);
    const [notasEditadas, setNotasEditadas] = useState(false);

    const [formData, setFormData] = useState(createInitialFormData);
    const [items, setItems] = useState([
        { id: 1, descripcion: '', cantidad: 1, precioUnitario: 0 }
    ]);

    // Las notas siguen la opción de IVA mientras el usuario no las haya editado a mano
    useEffect(() => {
        if (!notasEditadas) {
            setFormData(prev => ({ ...prev, notas: notasPorDefecto(prev.incluirIva) }));
        }
    }, [formData.incluirIva, notasEditadas]);

    const cargarProximoNumero = useCallback(() => {
        obtenerProximoNumeroCotizacion()
            .then(numero => setPreviewQuotationNumber(numero))
            .catch(err => {
                console.error('Error obteniendo número:', err);
                setPreviewQuotationNumber('COT-BORRADOR');
            });
    }, []);

    useEffect(() => {
        cargarProximoNumero();
    }, [cargarProximoNumero]);

    // Precarga dimensiones reales del logo Infiniguard
    useEffect(() => {
        const img = new Image();
        img.onload = () => {
            const targetH = 18;
            const ratio = img.naturalWidth / img.naturalHeight;
            setLogoDims({ w: targetH * ratio, h: targetH });
        };
        img.src = logoInfiniguard;
    }, []);

    const agregarItem = () => {
        const newId = items.length > 0 ? Math.max(...items.map(i => i.id)) + 1 : 1;
        setItems([...items, { id: newId, descripcion: '', cantidad: 1, precioUnitario: 0 }]);
    };

    const eliminarItem = (id) => {
        if (items.length > 1) {
            setItems(items.filter(item => item.id !== id));
        } else {
            toast.error('Debe haber al menos un concepto');
        }
    };

    const actualizarItem = (id, field, value) => {
        setItems(items.map(item =>
            item.id === id ? { ...item, [field]: value } : item
        ));
    };

    const calcularSubtotal = (item) => {
        return (parseFloat(item.cantidad) || 0) * (parseFloat(item.precioUnitario) || 0);
    };

    const calcularTotalItems = () => {
        return items.reduce((sum, item) => sum + calcularSubtotal(item), 0);
    };

    const calcularDescuento = () => {
        return calcularTotalItems() * (parseFloat(formData.descuento) || 0) / 100;
    };

    const calcularImpuesto = () => {
        if (!formData.incluirIva) return 0;
        return (calcularTotalItems() - calcularDescuento()) * (parseFloat(formData.impuesto) || 0) / 100;
    };

    const calcularTotal = () => {
        return calcularTotalItems() - calcularDescuento() + calcularImpuesto();
    };

    const formatCurrency = (value) => {
        const currencyCode = formData.moneda || 'MXN';
        const formatted = new Intl.NumberFormat('es-MX', {
            style: 'currency',
            currency: currencyCode
        }).format(value);
        return currencyCode === 'MXN' ? `${formatted} MXN` : formatted;
    };

    const validarFormulario = () => {
        if (!formData.clienteNombre.trim()) {
            toast.error('Por favor ingresa el nombre del cliente');
            return false;
        }
        if (!formData.titulo.trim()) {
            toast.error('Por favor ingresa el título de la cotización');
            return false;
        }
        if (items.some(item => !item.descripcion || !item.descripcion.trim())) {
            toast.error('Todos los conceptos deben tener descripción');
            return false;
        }
        if (items.every(item => calcularSubtotal(item) === 0)) {
            toast.error('Debe haber al menos un concepto con precio mayor a $0');
            return false;
        }
        return true;
    };

    const generarDocumentoPDF = (quotationNum) => {
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.width;
        let yPos = 10;

        const img = new Image();
        img.src = logoInfiniguard;

        try {
            doc.addImage(img, 'PNG', 14, yPos, logoDims.w, logoDims.h);
        } catch (error) {
            console.warn('Error loading logo, using text fallback:', error);
            doc.setTextColor(60, 60, 60);
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text('INFINIGUARD', 14, yPos + 10);
        }

        doc.setTextColor(80, 80, 80);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text('Cotización', pageWidth - 14, yPos + 5, { align: 'right' });
        doc.setFontSize(16);
        doc.setTextColor(60, 60, 60);
        doc.text(quotationNum, pageWidth - 14, yPos + 12, { align: 'right' });

        yPos = 35;
        doc.setDrawColor(200, 200, 200);
        doc.setLineWidth(0.5);
        doc.line(14, yPos, pageWidth - 14, yPos);

        yPos = 45;

        doc.setTextColor(60, 60, 60);
        doc.setFontSize(18);
        doc.setFont('helvetica', 'bold');
        doc.text('Cotización', pageWidth / 2, yPos, { align: 'center' });

        yPos += 10;

        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`Fecha: ${formData.fecha}`, 14, yPos);
        doc.text(`Válida por: ${formData.validez} días`, pageWidth - 14, yPos, { align: 'right' });

        yPos += 7;

        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(60, 60, 60);
        doc.text('Emisor: INFINIGUARD', 14, yPos);
        doc.setFont('helvetica', 'normal');
        doc.text('RFC: IME191002KLA', pageWidth - 14, yPos, { align: 'right' });

        yPos += 5;
        doc.text('KAPPA 420, PARQUE INDUSTRIAL MILENIUM, APODACA N.L. MEXICO, CP 66626', 14, yPos);

        yPos += 7;
        doc.setFont('helvetica', 'bold');
        doc.text(`${formData.titulo}`, 14, yPos);

        yPos += 10;

        const boxStartY = yPos;
        let boxContentHeight = 9;
        if (formData.clienteEmpresa) boxContentHeight += 5;
        if (formData.clienteEmail) boxContentHeight += 5;
        if (formData.clienteTelefono) boxContentHeight += 5;
        if (formData.clienteDireccion) {
            const direccionLines = doc.splitTextToSize(formData.clienteDireccion, pageWidth - 60);
            boxContentHeight += 5 + (direccionLines.length - 1) * 4;
        }
        boxContentHeight += 4;

        doc.setDrawColor(200, 200, 200);
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(14, boxStartY, pageWidth - 28, boxContentHeight, 2, 2, 'FD');

        yPos += 6;
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.text('CLIENTE:', 18, yPos);
        doc.setFont('helvetica', 'normal');
        doc.text(formData.clienteNombre || '—', 35, yPos);

        if (formData.clienteEmpresa) {
            yPos += 5;
            doc.text('Empresa:', 18, yPos);
            doc.text(formData.clienteEmpresa, 35, yPos);
        }
        if (formData.clienteEmail) {
            yPos += 5;
            doc.text('Email:', 18, yPos);
            doc.text(formData.clienteEmail, 35, yPos);
        }
        if (formData.clienteTelefono) {
            yPos += 5;
            doc.text('Teléfono:', 18, yPos);
            doc.text(formData.clienteTelefono, 35, yPos);
        }
        if (formData.clienteDireccion) {
            yPos += 5;
            doc.text('Dirección:', 18, yPos);
            const direccionLines = doc.splitTextToSize(formData.clienteDireccion, pageWidth - 60);
            doc.text(direccionLines, 35, yPos);
            yPos += (direccionLines.length - 1) * 4;
        }

        yPos += boxContentHeight - (yPos - boxStartY) + 12;

        if (formData.descripcion) {
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(60, 60, 60);
            doc.text('Descripción:', 18, yPos);
            yPos += 5;
            doc.setFont('helvetica', 'normal');
            const descLines = doc.splitTextToSize(formData.descripcion, pageWidth - 35);
            doc.text(descLines, 18, yPos);
            yPos += descLines.length * 5 + 5;
        }

        const tableData = items.map(item => [
            item.descripcion,
            item.cantidad.toString(),
            formatCurrency(item.precioUnitario),
            formatCurrency(calcularSubtotal(item))
        ]);

        autoTable(doc, {
            startY: yPos,
            head: [['Descripción', 'Cantidad', 'Precio Unit.', 'Subtotal']],
            body: tableData,
            theme: 'grid',
            headStyles: {
                fillColor: [100, 100, 100],
                textColor: 255,
                fontStyle: 'bold',
                fontSize: 9
            },
            bodyStyles: {
                fontSize: 9,
                textColor: [60, 60, 60]
            },
            columnStyles: {
                0: { cellWidth: 'auto' },
                1: { cellWidth: 25, halign: 'center' },
                2: { cellWidth: 35, halign: 'right' },
                3: { cellWidth: 35, halign: 'right' }
            },
            margin: { left: 14, right: 14 }
        });

        yPos = doc.lastAutoTable.finalY + 8;

        const totalsX = pageWidth - 14;
        const totalsLabelX = totalsX - 70;

        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(60, 60, 60);

        if (formData.incluirIva || parseFloat(formData.descuento) > 0) {
            doc.text('Subtotal:', totalsLabelX, yPos);
            doc.text(formatCurrency(calcularTotalItems()), totalsX, yPos, { align: 'right' });
            yPos += 5;
        }

        if (parseFloat(formData.descuento) > 0) {
            doc.text(`Descuento (${formData.descuento}%):`, totalsLabelX, yPos);
            doc.text(`-${formatCurrency(calcularDescuento())}`, totalsX, yPos, { align: 'right' });
            yPos += 5;
        }

        if (formData.incluirIva) {
            doc.text(`IVA (${formData.impuesto}%):`, totalsLabelX, yPos);
            doc.text(formatCurrency(calcularImpuesto()), totalsX, yPos, { align: 'right' });
        } else {
            doc.text('IVA:', totalsLabelX, yPos);
            doc.text('No incluido', totalsX, yPos, { align: 'right' });
        }
        yPos += 6;

        doc.setDrawColor(100, 100, 100);
        doc.setLineWidth(0.5);
        doc.line(totalsLabelX - 5, yPos - 4, totalsX, yPos - 4);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(60, 60, 60);
        doc.text('TOTAL:', totalsLabelX, yPos);
        doc.text(formatCurrency(calcularTotal()), totalsX, yPos, { align: 'right' });

        yPos += 15;

        const pageHeight = doc.internal.pageSize.height;
        const footerHeight = 20;
        const maxY = pageHeight - footerHeight;
        const lineH = 4;

        if (formData.notas) {
            doc.setFontSize(8);
            const notasLines = doc.splitTextToSize(formData.notas, pageWidth - 28);
            const notasHeight = 8 + (notasLines.length * lineH) + 6;

            if (yPos + notasHeight > maxY) {
                doc.addPage();
                yPos = 20;
            }

            doc.setFontSize(10);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(60, 60, 60);
            doc.text('NOTAS IMPORTANTES:', 14, yPos);
            yPos += 6;

            doc.setFontSize(8);
            doc.setFont('helvetica', 'normal');
            for (const line of notasLines) {
                if (yPos + lineH > maxY) {
                    doc.addPage();
                    yPos = 20;
                }
                doc.text(line, 14, yPos);
                yPos += lineH;
            }
            yPos += 6;
        }

        const footerY = doc.internal.pageSize.height - 15;
        doc.setFontSize(8);
        doc.setTextColor(128, 128, 128);

        if (formData.creadoPor) {
            doc.text(`Creado por: ${formData.creadoPor}`, 14, footerY);
        }

        // --- PÁGINAS EXTRA: TÉRMINOS Y CONDICIONES GENERALES (opcional) ---
        if (formData.incluirTyc && formData.terminosGenerales.trim()) {
            const tycLineH = 4.2;
            const textWidth = pageWidth - 28;
            doc.addPage();
            let ty = 22;

            doc.setTextColor(40, 40, 40);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(12);
            const titleLines = doc.splitTextToSize('TÉRMINOS Y CONDICIONES GENERALES DE LA PROPUESTA COMERCIAL', textWidth);
            doc.text(titleLines, pageWidth / 2, ty, { align: 'center' });
            ty += titleLines.length * 5 + 1;
            doc.setFontSize(10);
            doc.text('INFINIGUARD MÉXICO', pageWidth / 2, ty, { align: 'center' });
            ty += 9;

            const ensureSpace = (needed) => {
                if (ty + needed > pageHeight - 18) {
                    doc.addPage();
                    ty = 20;
                }
            };

            for (const rawLine of formData.terminosGenerales.split('\n')) {
                const text = rawLine.trim();
                if (!text) continue;

                const isBullet = text.startsWith('•');
                const isHeading = !isBullet && /^\d+\.\s+\S/.test(text) && text === text.toUpperCase();

                if (isHeading) {
                    ty += 3;
                    ensureSpace(tycLineH * 3);
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(9.5);
                    doc.setTextColor(40, 40, 40);
                    const hLines = doc.splitTextToSize(text, textWidth);
                    doc.text(hLines, 14, ty);
                    ty += hLines.length * (tycLineH + 0.6) + 1.5;
                } else if (isBullet) {
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(8.5);
                    doc.setTextColor(60, 60, 60);
                    const bLines = doc.splitTextToSize(text.replace(/^•\s*/, ''), textWidth - 10);
                    ensureSpace(tycLineH);
                    doc.text('•', 18, ty);
                    for (const l of bLines) {
                        ensureSpace(tycLineH);
                        doc.text(l, 22, ty);
                        ty += tycLineH;
                    }
                    ty += 0.8;
                } else {
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(8.5);
                    doc.setTextColor(60, 60, 60);
                    const pLines = doc.splitTextToSize(text, textWidth);
                    for (const l of pLines) {
                        ensureSpace(tycLineH);
                        doc.text(l, 14, ty);
                        ty += tycLineH;
                    }
                    ty += 1.5;
                }
            }
        }

        return doc;
    };

    // Vista previa en tiempo real
    useEffect(() => {
        let activeUrl = null;
        const timer = setTimeout(() => {
            try {
                const doc = generarDocumentoPDF(previewQuotationNumber);
                const blob = doc.output('blob');
                activeUrl = URL.createObjectURL(blob);
                setPdfPreviewUrl(activeUrl);
            } catch (error) {
                console.error('Error generating preview', error);
            }
        }, 400);

        return () => {
            clearTimeout(timer);
            if (activeUrl) URL.revokeObjectURL(activeUrl);
        };
    }, [formData, items, logoDims, previewQuotationNumber]);

    const generarYGuardarPDF = async () => {
        if (loading) return;
        if (!validarFormulario()) return;

        setLoading(true);
        const loadingToast = toast.loading('Generando y guardando cotización...');

        try {
            const quotationNumber = previewQuotationNumber.trim() || await obtenerProximoNumeroCotizacion();
            const doc = generarDocumentoPDF(quotationNumber);

            const fileName = `${quotationNumber}_${formData.clienteNombre.replace(/\s+/g, '_')}.pdf`;
            doc.save(fileName);

            const pdfBlob = doc.output('blob');
            const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

            const uploadRes = await subirPDFCotizacion(pdfFile);
            if (!uploadRes.url) {
                throw new Error('No se recibió URL del PDF después de subir');
            }

            const datosDocumento = {
                numero: quotationNumber,
                fecha: formData.fecha,
                cliente: {
                    nombre: formData.clienteNombre,
                    empresa: formData.clienteEmpresa,
                    email: formData.clienteEmail,
                    telefono: formData.clienteTelefono,
                    direccion: formData.clienteDireccion
                },
                titulo: formData.titulo,
                descripcion: formData.descripcion,
                productos: items,
                subtotal: calcularTotalItems(),
                incluirIva: formData.incluirIva,
                iva: calcularImpuesto(),
                total: calcularTotal(),
                moneda: formData.moneda,
                validez: formData.validez,
                notas: formData.notas,
                creadoPor: formData.creadoPor || 'Infiniguard',
                pdfUrl: uploadRes.url,
                logo: 'INFINIGUARD'
            };

            await guardarCotizacionSimple(datosDocumento, false);

            toast.success(`Cotización ${quotationNumber} guardada y descargada`, { id: loadingToast });
            setCotizacionGuardada({
                numero: quotationNumber,
                clienteNombre: formData.clienteNombre,
                total: formatCurrency(calcularTotal()),
                fileName,
                doc
            });
        } catch (error) {
            console.error('Error al procesar cotización:', error);
            toast.error('Error al guardar la cotización', { id: loadingToast });
        } finally {
            setLoading(false);
        }
    };

    const handleNuevaCotizacion = () => {
        setCotizacionGuardada(null);
        setNotasEditadas(false);
        setFormData(createInitialFormData());
        setItems([{ id: 1, descripcion: '', cantidad: 1, precioUnitario: 0 }]);
        cargarProximoNumero();
        toast.success('Lista para una nueva cotización');
    };

    const set = (key) => (e) => setFormData({ ...formData, [key]: e.target.value });

    return (
        <div className="min-h-screen lg:h-screen flex flex-col bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-100 font-sans">
            {/* Banner de confirmación tras guardar */}
            {cotizacionGuardada && (
                <div className="bg-emerald-50 border-b border-emerald-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-sm font-bold text-emerald-900">
                                ¡Cotización {cotizacionGuardada.numero} creada con éxito!
                            </p>
                            <p className="text-xs text-emerald-700">
                                Cliente: {cotizacionGuardada.clienteNombre} • Total: {cotizacionGuardada.total}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => cotizacionGuardada.doc.save(cotizacionGuardada.fileName)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold bg-white text-emerald-700 border border-emerald-300 hover:bg-emerald-100 px-3 py-2 rounded-xl transition-all cursor-pointer"
                        >
                            <Download className="w-3.5 h-3.5" />
                            Descargar de nuevo
                        </button>
                        <button
                            type="button"
                            onClick={handleNuevaCotizacion}
                            className="inline-flex items-center gap-1.5 text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 px-3.5 py-2 rounded-xl transition-all cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Nueva cotización
                        </button>
                    </div>
                </div>
            )}

            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">
                {/* ================= FORMULARIO ================= */}
                <div
                    className={`w-full lg:w-[520px] xl:w-[560px] shrink-0 flex flex-col overflow-hidden bg-white lg:border-r border-slate-200 ${
                        vistaMovil === 'preview' ? 'hidden lg:flex' : 'flex'
                    }`}
                >
                    <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 flex flex-col gap-8">
                        {/* 1. Cliente */}
                        <Section n="1" title="¿Para quién es?" subtitle="Datos del cliente" icon={User} color="blue">
                            <Field label="Nombre del cliente" required icon={User}>
                                <input type="text" value={formData.clienteNombre} onChange={set('clienteNombre')} placeholder="Ej. Carlos Mendoza" className={inputCls} />
                            </Field>
                            <Field label="Empresa" icon={Building2}>
                                <input type="text" value={formData.clienteEmpresa} onChange={set('clienteEmpresa')} placeholder="Ej. Industrias del Norte" className={inputCls} />
                            </Field>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Field label="Correo" icon={Mail}>
                                    <input type="email" value={formData.clienteEmail} onChange={set('clienteEmail')} placeholder="correo@empresa.com" className={inputCls} />
                                </Field>
                                <Field label="Teléfono" icon={Phone}>
                                    <input type="tel" value={formData.clienteTelefono} onChange={set('clienteTelefono')} placeholder="81 1234 5678" className={inputCls} />
                                </Field>
                            </div>
                            <Field label="Dirección" icon={MapPin}>
                                <input type="text" value={formData.clienteDireccion} onChange={set('clienteDireccion')} placeholder="Calle, número, colonia, ciudad" className={inputCls} />
                            </Field>
                        </Section>

                        {/* 2. Proyecto */}
                        <Section n="2" title="¿De qué trata?" subtitle="Información del proyecto" icon={Sparkles} color="indigo">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Field label="Número de cotización" required icon={FileText}>
                                    <input
                                        type="text"
                                        value={previewQuotationNumber}
                                        onChange={e => setPreviewQuotationNumber(e.target.value)}
                                        placeholder="COT-013036"
                                        className={`${inputCls} font-bold text-blue-700`}
                                    />
                                </Field>
                                <Field label="Fecha" icon={Calendar}>
                                    <input type="date" value={formData.fecha} onChange={set('fecha')} className={inputCls} />
                                </Field>
                            </div>
                            <Field label="Título de la cotización" required>
                                <input type="text" value={formData.titulo} onChange={set('titulo')} placeholder="Ej. Recubrimiento anticorrosivo en condensadores" className={inputPlain} />
                            </Field>
                            <Field label="Atendido por">
                                <input type="text" value={formData.creadoPor} onChange={set('creadoPor')} placeholder="Nombre del asesor" className={inputPlain} />
                            </Field>
                            <Field label="Descripción (opcional)">
                                <textarea value={formData.descripcion} onChange={set('descripcion')} rows={3} placeholder="Breve resumen del alcance o equipos a intervenir..." className={`${inputPlain} resize-none`} />
                            </Field>
                        </Section>

                        {/* 3. Conceptos */}
                        <Section
                            n="3"
                            title="¿Qué incluye?"
                            subtitle="Servicios o productos"
                            icon={FileText}
                            color="emerald"
                            action={
                                <button
                                    type="button"
                                    onClick={agregarItem}
                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-3.5 py-2 rounded-xl transition-all shadow-sm shadow-blue-600/20 cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    Agregar
                                </button>
                            }
                        >
                            <div className="flex flex-col gap-4">
                                {items.map((item, idx) => (
                                    <div key={item.id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col gap-3.5">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                                                Concepto {idx + 1}
                                            </span>
                                            {items.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => eliminarItem(item.id)}
                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg transition-all cursor-pointer"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                    Quitar
                                                </button>
                                            )}
                                        </div>
                                        <Field label="Descripción" required>
                                            <input
                                                type="text"
                                                value={item.descripcion}
                                                onChange={e => actualizarItem(item.id, 'descripcion', e.target.value)}
                                                placeholder="Ej. Recubrimiento de condensador 5 TR"
                                                className={inputPlain}
                                            />
                                        </Field>
                                        <div className="grid grid-cols-5 gap-3">
                                            <div className="col-span-2">
                                                <Field label="Cantidad">
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={item.cantidad}
                                                        onFocus={e => e.target.select()}
                                                        onChange={e => actualizarItem(item.id, 'cantidad', e.target.value)}
                                                        className={`${inputPlain} text-center font-semibold ${noSpin}`}
                                                    />
                                                </Field>
                                            </div>
                                            <div className="col-span-3">
                                                <Field label="Precio unitario">
                                                    <div className="relative">
                                                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-semibold">$</span>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            step="0.01"
                                                            value={item.precioUnitario}
                                                            onFocus={e => e.target.select()}
                                                            onChange={e => actualizarItem(item.id, 'precioUnitario', e.target.value)}
                                                            className={`${inputPlain} pl-8 text-right font-semibold ${noSpin}`}
                                                        />
                                                    </div>
                                                </Field>
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between rounded-xl bg-white border border-blue-100 px-3.5 py-2">
                                            <span className="text-xs font-semibold text-slate-500">Subtotal</span>
                                            <span className="text-sm font-extrabold text-blue-700">{formatCurrency(calcularSubtotal(item))}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Section>

                        {/* 4. Totales */}
                        <Section n="4" title="Moneda e impuestos" subtitle="Ajusta IVA, descuento y vigencia" icon={DollarSign} color="amber">
                            <div className="grid grid-cols-2 gap-4">
                                <Field label="Moneda">
                                    <select value={formData.moneda} onChange={set('moneda')} className={`${inputPlain} font-semibold cursor-pointer`}>
                                        <option value="MXN">MXN – Peso mexicano</option>
                                        <option value="USD">USD – Dólar</option>
                                    </select>
                                </Field>
                                <Field label="Vigencia (días)" icon={Clock}>
                                    <input type="number" min="1" value={formData.validez} onChange={set('validez')} className={`${inputCls} font-semibold ${noSpin}`} />
                                </Field>
                                <Field label="Tratamiento de IVA">
                                    <select
                                        value={formData.incluirIva ? 'con_iva' : 'no_incluido'}
                                        onChange={e => setFormData({ ...formData, incluirIva: e.target.value === 'con_iva' })}
                                        className={`${inputPlain} font-semibold cursor-pointer`}
                                    >
                                        <option value="con_iva">Con IVA</option>
                                        <option value="no_incluido">IVA no incluido</option>
                                    </select>
                                </Field>
                                {formData.incluirIva ? (
                                    <Field label="IVA (%)" icon={Percent}>
                                        <input type="number" min="0" max="100" value={formData.impuesto} onChange={set('impuesto')} className={`${inputCls} font-semibold ${noSpin}`} />
                                    </Field>
                                ) : (
                                    <Field label="Descuento (%)" icon={Percent}>
                                        <input type="number" min="0" max="100" value={formData.descuento} onFocus={e => e.target.select()} onChange={set('descuento')} className={`${inputCls} font-semibold ${noSpin}`} />
                                    </Field>
                                )}
                                {formData.incluirIva && (
                                    <div className="col-span-2">
                                        <Field label="Descuento (%)" icon={Percent}>
                                            <input type="number" min="0" max="100" value={formData.descuento} onFocus={e => e.target.select()} onChange={set('descuento')} className={`${inputCls} font-semibold ${noSpin}`} />
                                        </Field>
                                    </div>
                                )}
                            </div>
                        </Section>

                        {/* 5. Notas y garantías */}
                        <Section n="5" title="¿Algo importante que aclarar?" subtitle="Notas importantes del PDF (editable)" icon={ShieldCheck} color="violet">
                            <Field label="Notas importantes">
                                <textarea value={formData.notas} onChange={e => { setNotasEditadas(true); setFormData({ ...formData, notas: e.target.value }); }} rows={5} className={`${inputPlain} text-xs leading-relaxed resize-y`} />
                            </Field>
                            <button
                                type="button"
                                onClick={() => { setNotasEditadas(false); setFormData({ ...formData, notas: notasPorDefecto(formData.incluirIva) }); }}
                                className="self-start inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 hover:text-violet-900 bg-white/70 hover:bg-white px-3 py-2 rounded-xl transition-all cursor-pointer"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restaurar notas estándar
                            </button>
                        </Section>

                        {/* 6. Términos y condiciones generales (páginas extra) */}
                        <Section n="6" title="¿Agregar términos generales?" subtitle="Se añaden como páginas extra al final del PDF" icon={ScrollText} color="rose">
                            <label className="flex items-start gap-3 bg-white/70 hover:bg-white rounded-xl p-3.5 cursor-pointer transition-colors">
                                <input
                                    type="checkbox"
                                    checked={formData.incluirTyc}
                                    onChange={e => setFormData({ ...formData, incluirTyc: e.target.checked })}
                                    className="mt-0.5 w-5 h-5 accent-rose-600 cursor-pointer shrink-0"
                                />
                                <span>
                                    <span className="block text-sm font-bold text-slate-800">
                                        Incluir Términos y Condiciones Generales
                                    </span>
                                    <span className="block text-xs text-slate-500">
                                        Propuesta comercial de INFINIGUARD MÉXICO (vigencia, alcance, garantías, responsabilidades, etc.)
                                    </span>
                                </span>
                            </label>

                            {formData.incluirTyc && (
                                <>
                                    <Field label="Texto de los términos (editable)">
                                        <textarea
                                            value={formData.terminosGenerales}
                                            onChange={set('terminosGenerales')}
                                            rows={16}
                                            className={`${inputPlain} text-xs leading-relaxed resize-y`}
                                        />
                                    </Field>
                                    <p className="text-[11px] text-slate-500 -mt-2">
                                        Tip: una línea como <b>1. TÍTULO</b> en mayúsculas es un encabezado, y las que empiezan con <b>•</b> son viñetas.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setFormData({ ...formData, terminosGenerales: TERMINOS_GENERALES_DEFAULT })}
                                        className="self-start inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 hover:text-rose-900 bg-white/70 hover:bg-white px-3 py-2 rounded-xl transition-all cursor-pointer"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                        Restaurar texto original
                                    </button>
                                </>
                            )}
                        </Section>

                        {/* Botón final: guardar y descargar */}
                        <button
                            type="button"
                            onClick={generarYGuardarPDF}
                            disabled={loading}
                            className="w-full flex items-center justify-center gap-2.5 text-base font-extrabold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white px-6 py-4 rounded-2xl transition-all disabled:opacity-60 shadow-lg shadow-emerald-600/25 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                        >
                            {loading ? (
                                <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                            ) : (
                                <Download className="w-5 h-5" />
                            )}
                            <span>{loading ? 'Procesando...' : 'Guardar y Descargar PDF'}</span>
                        </button>
                    </div>
                </div>

                {/* ================= PREVIEW ================= */}
                <div
                    className={`relative flex-1 flex flex-col overflow-hidden bg-slate-300/50 ${
                        vistaMovil === 'form' ? 'hidden lg:flex' : 'flex min-h-screen'
                    }`}
                >
                    <PDFPreviewer url={pdfPreviewUrl} loading={!pdfPreviewUrl} fit="page" />


                </div>
            </div>

            {/* Botón flotante móvil */}
            <div className="lg:hidden fixed bottom-5 left-4 z-50">
                <button
                    type="button"
                    onClick={() => setVistaMovil(vistaMovil === 'form' ? 'preview' : 'form')}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900 text-white text-xs font-bold shadow-lg shadow-slate-900/25 cursor-pointer"
                >
                    {vistaMovil === 'form' ? (
                        <><Eye className="w-4 h-4" /> Ver PDF</>
                    ) : (
                        <><Edit3 className="w-4 h-4" /> Editar</>
                    )}
                </button>
            </div>
        </div>
    );
};

export default CotizarPublico;
