import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LayoutDashboard, FileText, Calendar, BarChart3, Search, 
  Filter, Eye, Clock, CheckCircle, AlertCircle, Printer, 
  ChevronRight, ArrowRight, User, Building, MapPin, Phone, Mail,
  Loader2, X, RefreshCw, Trash2, Edit2, Check
} from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, 
  ResponsiveContainer, PieChart, Pie, Cell 
} from 'recharts';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Expediente, Usuario, Movimiento } from '../types';
import { cn, formatDate } from '../lib/utils';
import { GAS_URL, fetchGAS } from '../services/gasService';

interface AdminCRMProps {
  user: Usuario;
}

const ESTADOS_COMUNES = [
  'Iniciado',
  'En Revisión',
  'Notificado',
  'Audiencia Programada',
  'Traslado',
  'Auto Imputación',
  'Conciliado',
  'Sin Acuerdo',
  'Archivado'
];

export default function AdminCRM({ user }: AdminCRMProps) {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'expedientes' | 'agenda' | 'reportes'>('dashboard');
  const [expedientes, setExpedientes] = useState<Expediente[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedExpediente, setSelectedExpediente] = useState<Expediente | null>(null);
  const [newStatus, setNewStatus] = useState('');
  const [customStatus, setCustomStatus] = useState('');
  const [statusDate, setStatusDate] = useState(new Date().toISOString().slice(0, 16));
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('08:00');
  const [editingMovIndex, setEditingMovIndex] = useState<number | null>(null);
  const [editMovValue, setEditMovValue] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [lastActionTimestamp, setLastActionTimestamp] = useState<number>(0);
  const [confirmingDeleteIndex, setConfirmingDeleteIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState('');
  const [expedienteIdToSchedule, setExpedienteIdToSchedule] = useState('');
  const [agendaSearchTerm, setAgendaSearchTerm] = useState('');

  useEffect(() => {
    fetchExpedientes();
    
    // Auto-refresh every 1 minute
    const interval = setInterval(() => {
      fetchExpedientes(true);
    }, 60000);

    return () => clearInterval(interval);
  }, []);

  const fetchExpedientes = async (isBackground = false, retries = 2) => {
    // Si hubo una acción reciente (menos de 10 segundos), omitir el refresh en segundo plano
    // para evitar sobrescribir con datos que quizás aún no se procesaron en el Sheet
    if (isBackground && Date.now() - lastActionTimestamp < 10000) {
      return;
    }

    if (!isBackground) setLoading(true);
    else setRefreshing(true);
    
    try {
      const data = await fetchGAS({ action: 'obtenerExpedientes' });
      
      if (!Array.isArray(data)) {
        throw new Error('La respuesta del servidor no es una lista válida de expedientes');
      }

      const parsedData = data.map((exp: any) => {
        let movs = exp.movimientos;
        if (typeof movs === 'string') {
          try {
            movs = JSON.parse(movs);
          } catch (e) {
            movs = [];
          }
        }
        
        let docs = exp.documentos;
        if (typeof docs === 'string') {
          try {
            docs = JSON.parse(docs);
          } catch (e) {
            docs = [];
          }
        }

        return {
          ...exp,
          movimientos: Array.isArray(movs) ? movs : [],
          documentos: Array.isArray(docs) ? docs : []
        };
      });
      setExpedientes(parsedData);
      setLastUpdated(new Date());
      setError(''); // Limpiar error si tiene éxito
    } catch (error) {
      console.error('Error fetching data from GAS:', error);
      setError('Error de conexión: No se pudieron cargar los expedientes. Verifica que el script de Google esté publicado como "Cualquier persona" y que no haya bloqueos de red.');
    } finally {
      if (!isBackground) setLoading(false);
      setRefreshing(false);
    }
  };

  const handleUpdateStatus = async () => {
    if (!selectedExpediente || (!newStatus && !customStatus)) return;

    const estado = newStatus === 'Otro' ? customStatus : newStatus;
    const movimiento: Movimiento = {
      estado,
      fecha: new Date(statusDate).toISOString().split('T')[0],
      usuario: user.usuario
    };

    const updatedMovimientos = [...selectedExpediente.movimientos, movimiento];

    const payload = {
      action: 'actualizarMovimientos',
      id: selectedExpediente.id,
      movimientos: updatedMovimientos,
      ultimoEstado: estado,
      fechaAudiencia: selectedExpediente.fechaAudiencia || "",
      horaAudiencia: selectedExpediente.horaAudiencia || ""
    };

    setSaving(true);
    setSaveSuccess(false);

    const attemptUpdate = async (retries = 2) => {
      try {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = GAS_URL;
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = 'payload';
        input.value = JSON.stringify(payload);
        form.appendChild(input);
        document.body.appendChild(form);

        await fetch(form.action, {
          method: 'POST',
          mode: 'no-cors',
          body: new URLSearchParams(new FormData(form) as any)
        });

        // Actualización local inmediata para UI
        const updatedExp = {
          ...selectedExpediente,
          movimientos: updatedMovimientos
        };
        
        setExpedientes(prev => prev.map(e => e.id === updatedExp.id ? updatedExp : e));
        setSelectedExpediente(updatedExp);
        setLastActionTimestamp(Date.now());
        setNewStatus('');
        setCustomStatus('');
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      } catch (error) {
        console.error('Error updating status in GAS:', error);
        if (retries > 0) {
          setTimeout(() => attemptUpdate(retries - 1), 1500);
        } else {
          setError('Error al actualizar el estado. Reintenta en unos instantes.');
        }
      } finally {
        setSaving(false);
      }
    };

    attemptUpdate();
  };

  const handleUpdateAudiencia = async (expToUpdate?: Expediente) => {
    const targetExp = expToUpdate || selectedExpediente;
    if (!targetExp || !selectedDate || !selectedTime) return;

    const movimiento = {
      estado: 'Audiencia Programada',
      fecha: new Date().toISOString().split('T')[0],
      usuario: user.usuario,
      observaciones: `Audiencia fijada para el ${selectedDate} a las ${selectedTime}`
    };

    const updatedMovimientos = [...targetExp.movimientos, movimiento];

    const payload = {
      action: 'actualizarMovimientos',
      id: targetExp.id,
      movimientos: updatedMovimientos,
      fechaAudiencia: selectedDate,
      horaAudiencia: selectedTime,
      ultimoEstado: 'Audiencia Programada'
    };

    setSaving(true);
    setSaveSuccess(false);

    const attemptUpdate = async (retries = 2) => {
      try {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = GAS_URL;
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = 'payload';
        input.value = JSON.stringify(payload);
        form.appendChild(input);
        document.body.appendChild(form);

        await fetch(form.action, {
          method: 'POST',
          mode: 'no-cors',
          body: new URLSearchParams(new FormData(form) as any)
        });

        const updatedExp = {
          ...targetExp,
          fechaAudiencia: selectedDate,
          horaAudiencia: selectedTime,
          movimientos: updatedMovimientos
        };
        setExpedientes(prev => prev.map(e => e.id === updatedExp.id ? updatedExp : e));
        if (selectedExpediente?.id === updatedExp.id) {
          setSelectedExpediente(updatedExp);
        }
        setLastActionTimestamp(Date.now());
        setSelectedDate('');
        setExpedienteIdToSchedule('');
        setAgendaSearchTerm('');
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      } catch (error) {
        console.error('Error updating audiencia in GAS:', error);
        if (retries > 0) {
          setTimeout(() => attemptUpdate(retries - 1), 1500);
        } else {
          setError('Error al programar la audiencia. Reintenta en unos instantes.');
        }
      } finally {
        setSaving(false);
      }
    };

    attemptUpdate();
  };

  const handleDeleteMovimiento = async (index: number) => {
    if (!selectedExpediente) return;

    setSaving(true);
    setSaveSuccess(false);

    const newMovimientos = [...selectedExpediente.movimientos];
    newMovimientos.splice(index, 1);
    
    const lastEstado = newMovimientos.length > 0 ? newMovimientos[newMovimientos.length - 1].estado : 'Sin Estado';

    const payload = {
      action: 'actualizarMovimientos',
      id: selectedExpediente.id,
      movimientos: newMovimientos,
      ultimoEstado: lastEstado,
      fechaAudiencia: selectedExpediente.fechaAudiencia || "",
      horaAudiencia: selectedExpediente.horaAudiencia || ""
    };

    const attemptDelete = async (retries = 2) => {
      try {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = GAS_URL;
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = 'payload';
        input.value = JSON.stringify(payload);
        form.appendChild(input);
        document.body.appendChild(form);

        await fetch(form.action, {
          method: 'POST',
          mode: 'no-cors',
          body: new URLSearchParams(new FormData(form) as any)
        });

        const updatedExp = {
          ...selectedExpediente,
          movimientos: newMovimientos
        };
        setExpedientes(prev => prev.map(e => e.id === updatedExp.id ? updatedExp : e));
        setSelectedExpediente(updatedExp);
        setLastActionTimestamp(Date.now());
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      } catch (error) {
        console.error('Error deleting movimiento in GAS:', error);
        if (retries > 0) {
          setTimeout(() => attemptDelete(retries - 1), 1500);
        } else {
          setError('Error al eliminar el movimiento. Reintenta en unos instantes.');
        }
      } finally {
        setSaving(false);
      }
    };

    attemptDelete();
  };

  const handleSaveEditMovimiento = async (index: number) => {
    if (!selectedExpediente || !editMovValue) return;

    setSaving(true);
    setSaveSuccess(false);

    const newMovimientos = [...selectedExpediente.movimientos];
    newMovimientos[index] = {
      ...newMovimientos[index],
      estado: editMovValue
    };

    const lastEstado = newMovimientos[newMovimientos.length - 1].estado;

    const payload = {
      action: 'actualizarMovimientos',
      id: selectedExpediente.id,
      movimientos: newMovimientos,
      ultimoEstado: lastEstado,
      fechaAudiencia: selectedExpediente.fechaAudiencia || "",
      horaAudiencia: selectedExpediente.horaAudiencia || ""
    };

    const attemptEdit = async (retries = 2) => {
      try {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = GAS_URL;
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = 'payload';
        input.value = JSON.stringify(payload);
        form.appendChild(input);
        document.body.appendChild(form);

        await fetch(form.action, {
          method: 'POST',
          mode: 'no-cors',
          body: new URLSearchParams(new FormData(form) as any)
        });

        const updatedExp = {
          ...selectedExpediente,
          movimientos: newMovimientos
        };
        setExpedientes(prev => prev.map(e => e.id === updatedExp.id ? updatedExp : e));
        setSelectedExpediente(updatedExp);
        setLastActionTimestamp(Date.now());
        setEditingMovIndex(null);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      } catch (error) {
        console.error('Error editing movimiento in GAS:', error);
        if (retries > 0) {
          setTimeout(() => attemptEdit(retries - 1), 1500);
        } else {
          setError('Error al editar el movimiento. Reintenta en unos instantes.');
        }
      } finally {
        setSaving(false);
      }
    };

    attemptEdit();
  };

  const generatePDF = (exp: Expediente) => {
    const doc = new jsPDF();
    
    doc.setFontSize(20);
    doc.text('Defensa del Consumidor', 105, 20, { align: 'center' });
    doc.setFontSize(14);
    doc.text('Cédula de Notificación de Audiencia', 105, 30, { align: 'center' });
    
    doc.setDrawColor(200);
    doc.line(20, 35, 190, 35);
    
    doc.setFontSize(12);
    doc.text(`Expediente N°: ${exp.numeroExpediente}`, 20, 50);
    doc.text(`Fecha de Emisión: ${new Date().toLocaleDateString()}`, 20, 60);
    
    doc.setFont('helvetica', 'bold');
    doc.text('DATOS DE LA AUDIENCIA', 20, 80);
    doc.setFont('helvetica', 'normal');
    doc.text(`Fecha: ${exp.fechaAudiencia}`, 20, 90);
    doc.text(`Hora: ${exp.horaAudiencia}`, 20, 100);
    
    doc.setFont('helvetica', 'bold');
    doc.text('PARTES INTERVINIENTES', 20, 120);
    doc.setFont('helvetica', 'normal');
    doc.text(`Denunciante: ${exp.nombreCompleto}`, 20, 130);
    doc.text(`Denunciado/s: ${exp.empresa1}${exp.empresa2 ? ', ' + exp.empresa2 : ''}`, 20, 140);
    
    doc.setFontSize(10);
    const text = "Se le notifica que deberá presentarse a la audiencia conciliatoria en la fecha y hora indicadas. La incomparecencia injustificada podrá dar lugar a las sanciones previstas en la normativa vigente.";
    const splitText = doc.splitTextToSize(text, 170);
    doc.text(splitText, 20, 160);
    
    doc.save(`Audiencia_${exp.numeroExpediente.replace('/', '-')}.pdf`);
  };

  const generateFullPDF = (exp: Expediente) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    
    // Header
    doc.setFontSize(22);
    doc.setTextColor(30, 41, 59); // slate-800
    doc.text('Defensa del Consumidor', pageWidth / 2, 20, { align: 'center' });
    
    doc.setFontSize(14);
    doc.setTextColor(71, 85, 105); // slate-600
    doc.text(`Expediente N°: ${exp.numeroExpediente}`, pageWidth / 2, 30, { align: 'center' });
    
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.line(20, 35, pageWidth - 20, 35);
    
    // Section: Personal Data
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text('DATOS DEL DENUNCIANTE', 20, 45);
    
    doc.setFont('helvetica', 'normal');
    const personalData = [
      ['Nombre Completo:', exp.nombreCompleto],
      ['DNI/CUIL:', exp.dniCuil],
      ['Teléfono:', exp.telefono],
      ['Correo:', exp.correo],
      ['Dirección:', `${exp.calle} ${exp.numeracion}, ${exp.barrio}`]
    ];
    
    autoTable(doc, {
      startY: 50,
      head: [],
      body: personalData,
      theme: 'plain',
      styles: { fontSize: 10, cellPadding: 2 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40 } }
    });
    
    let finalY = (doc as any).lastAutoTable.finalY + 10;
    
    // Section: Claim Details
    doc.setFont('helvetica', 'bold');
    doc.text('DETALLES DEL RECLAMO', 20, finalY);
    
    const claimData = [
      ['Tipo:', exp.tipo],
      ['Empresa Denunciada:', exp.empresa1],
      ['Otras Empresas:', exp.empresa2 || 'Ninguna']
    ];
    
    autoTable(doc, {
      startY: finalY + 5,
      head: [],
      body: claimData,
      theme: 'plain',
      styles: { fontSize: 10, cellPadding: 2 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40 } }
    });
    
    finalY = (doc as any).lastAutoTable.finalY + 10;
    
    // Section: Summary & Petitions
    doc.setFont('helvetica', 'bold');
    doc.text('RESUMEN Y PETICIONES', 20, finalY);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const resumenText = doc.splitTextToSize(`Resumen: ${exp.resumen}`, pageWidth - 40);
    doc.text(resumenText, 20, finalY + 10);
    
    const peticionesText = doc.splitTextToSize(`Peticiones: ${exp.peticiones}`, pageWidth - 40);
    doc.text(peticionesText, 20, finalY + 15 + (resumenText.length * 5));
    
    finalY = finalY + 25 + (resumenText.length * 5) + (peticionesText.length * 5);
    
    // Section: Audience
    if (exp.fechaAudiencia) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('AUDIENCIA PROGRAMADA', 20, finalY);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(`Fecha: ${exp.fechaAudiencia} - Hora: ${exp.horaAudiencia}`, 20, finalY + 8);
      finalY += 20;
    }
    
    // Section: Timeline
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('HISTORIAL DE MOVIMIENTOS', 20, finalY);
    
    const movsData = exp.movimientos.map(m => [
      formatDate(m.fecha),
      m.estado,
      m.usuario
    ]);
    
    autoTable(doc, {
      startY: finalY + 5,
      head: [['Fecha', 'Estado', 'Usuario']],
      body: movsData,
      headStyles: { fillColor: [30, 41, 59] },
      styles: { fontSize: 9 }
    });

    finalY = (doc as any).lastAutoTable.finalY + 10;

    // Section: Documentation
    if (exp.documentos && exp.documentos.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('DOCUMENTACIÓN ADJUNTA', 20, finalY);
      
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      exp.documentos.forEach((docUrl, index) => {
        doc.text(`Documento ${index + 1}: ${docUrl}`, 20, finalY + 8 + (index * 5));
      });
    }
    
    doc.save(`Expediente_${exp.numeroExpediente.replace('/', '-')}.pdf`);
  };

  const filteredExpedientes = useMemo(() => {
    return expedientes.filter(e => 
      e.nombreCompleto.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.numeroExpediente.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.empresa1.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [expedientes, searchTerm]);

  const stats = useMemo(() => {
    const total = expedientes.length;
    const lastEntered = expedientes[total - 1]?.fecha || '-';
    const states = expedientes.reduce((acc: any, e) => {
      const lastState = e.movimientos && e.movimientos.length > 0 
        ? e.movimientos[e.movimientos.length - 1].estado 
        : 'Sin Estado';
      acc[lastState] = (acc[lastState] || 0) + 1;
      return acc;
    }, {});

    return { total, lastEntered, states };
  }, [expedientes]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="animate-spin text-blue-600" size={48} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 lg:flex-row">
      {/* Sidebar Navigation */}
      <aside className="w-full lg:w-64">
        <div className="mb-4 flex items-center justify-between px-2">
          <div className="flex flex-col">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Menú</span>
            {lastUpdated && (
              <span className="text-[10px] text-slate-400">
                Sinc: {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
          <button 
            onClick={() => fetchExpedientes()}
            disabled={refreshing}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-500 transition-all hover:text-blue-600",
              refreshing && "animate-spin text-blue-600"
            )}
            title="Actualizar ahora"
          >
            <RefreshCw size={14} />
          </button>
        </div>
        <nav className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={cn(
              "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-all",
              activeTab === 'dashboard' ? "bg-blue-600 text-white shadow-lg shadow-blue-200" : "text-slate-600 hover:bg-slate-50"
            )}
          >
            <LayoutDashboard size={20} />
            Dashboard
          </button>
          <button
            onClick={() => setActiveTab('expedientes')}
            className={cn(
              "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-all",
              activeTab === 'expedientes' ? "bg-blue-600 text-white shadow-lg shadow-blue-200" : "text-slate-600 hover:bg-slate-50"
            )}
          >
            <FileText size={20} />
            Expedientes
          </button>
          
          {(user.rol === 'admin' || user.usuario === 'tiana' || user.usuario === 'ivan') && (
            <button
              onClick={() => setActiveTab('agenda')}
              className={cn(
                "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-all",
                activeTab === 'agenda' ? "bg-blue-600 text-white shadow-lg shadow-blue-200" : "text-slate-600 hover:bg-slate-50"
              )}
            >
              <Calendar size={20} />
              Agenda
            </button>
          )}

          <button
            onClick={() => setActiveTab('reportes')}
            className={cn(
              "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-all",
              activeTab === 'reportes' ? "bg-blue-600 text-white shadow-lg shadow-blue-200" : "text-slate-600 hover:bg-slate-50"
            )}
          >
            <BarChart3 size={20} />
            Reportes
          </button>
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1">
        {error && (
          <div className="mb-6 flex items-center justify-between rounded-2xl bg-red-50 p-4 text-sm font-bold text-red-600 border border-red-100">
            <div className="flex items-center gap-2">
              <AlertCircle size={20} />
              {error}
            </div>
            <button 
              onClick={() => {
                setError('');
                fetchExpedientes();
              }}
              className="rounded-lg bg-red-100 px-3 py-1 hover:bg-red-200 transition-colors"
            >
              Reintentar
            </button>
          </div>
        )}
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="grid gap-6 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <p className="text-sm font-medium text-slate-500">Total Expedientes</p>
                  <h4 className="mt-2 text-3xl font-bold text-slate-900">{stats.total}</h4>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <p className="text-sm font-medium text-slate-500">Último Ingresado</p>
                  <h4 className="mt-2 text-xl font-bold text-slate-900">
                    {stats.lastEntered !== '-' ? new Date(stats.lastEntered).toLocaleDateString() : '-'}
                  </h4>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <p className="text-sm font-medium text-slate-500">Estado Activo</p>
                  <h4 className="mt-2 text-xl font-bold text-blue-600">
                    {Object.keys(stats.states).length > 0 ? Object.keys(stats.states)[0] : 'N/A'}
                  </h4>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="mb-6 text-lg font-bold">Distribución por Estado</h3>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                      <BarChart data={Object.entries(stats.states).map(([name, value]) => ({ name, value }))}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" fontSize={12} />
                        <YAxis />
                        <Tooltip />
                        <Bar dataKey="value" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="mb-6 text-lg font-bold">Resumen de Actividad</h3>
                  <div className="space-y-4">
                    {expedientes.slice(-5).reverse().map((exp, i) => (
                      <div key={i} className="flex items-center gap-4 rounded-xl bg-slate-50 p-4">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                          <FileText size={20} />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-bold text-slate-900">{exp.nombreCompleto}</p>
                          <p className="text-xs text-slate-500">{exp.numeroExpediente} • {new Date(exp.fecha).toLocaleDateString()}</p>
                        </div>
                        <div className="text-right">
                          <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold uppercase text-blue-600">
                            {exp.movimientos && exp.movimientos.length > 0 
                              ? exp.movimientos[exp.movimientos.length - 1].estado 
                              : 'Sin Estado'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'expedientes' && (
            <motion.div
              key="expedientes"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              {/* Search and Filters */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    type="text"
                    placeholder="Buscar por nombre, expediente o empresa..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>
              </div>

              {/* Table */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-6 py-4">Expediente</th>
                        <th className="px-6 py-4">Denunciante</th>
                        <th className="px-6 py-4">Tipo</th>
                        <th className="px-6 py-4">Empresa</th>
                        <th className="px-6 py-4">Estado</th>
                        <th className="px-6 py-4">Últ. Movimiento</th>
                        <th className="px-6 py-4 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredExpedientes.map((exp) => {
                        const lastMov = exp.movimientos && exp.movimientos.length > 0 
                          ? exp.movimientos[exp.movimientos.length - 1] 
                          : null;
                        return (
                          <tr key={exp.id} className="transition-colors hover:bg-slate-50/50">
                            <td className="px-6 py-4 font-bold text-slate-900">{exp.numeroExpediente}</td>
                            <td className="px-6 py-4">
                              <div className="font-medium text-slate-900">{exp.nombreCompleto}</div>
                              <div className="text-xs text-slate-500">{exp.dniCuil}</div>
                            </td>
                            <td className="px-6 py-4">
                              <span className={cn(
                                "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                                exp.tipo === 'Producto' ? "bg-amber-50 text-amber-600" : "bg-purple-50 text-purple-600"
                              )}>
                                {exp.tipo}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-slate-600">{exp.empresa1}</td>
                            <td className="px-6 py-4">
                              <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                                {lastMov 
                                  ? (typeof lastMov.estado === 'string' && lastMov.estado.startsWith('[') ? 'Error' : lastMov.estado) 
                                  : 'Sin Estado'}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-slate-500">
                              {lastMov ? new Date(lastMov.fecha).toLocaleDateString() : '-'}
                            </td>
                            <td className="px-6 py-4 text-right">
                              <button
                                onClick={() => setSelectedExpediente(exp)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition-colors hover:bg-blue-600 hover:text-white"
                              >
                                <Eye size={16} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'agenda' && (
            <motion.div
              key="agenda"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-slate-900">Agenda de Audiencias</h2>
                <button 
                  onClick={() => window.print()}
                  className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white shadow-lg transition-all hover:bg-slate-800"
                >
                  <Printer size={18} />
                  Imprimir Día
                </button>
              </div>

              {/* Programar Nueva Audiencia */}
              {(user.rol === 'admin' || user.usuario === 'tiana' || user.usuario === 'ivan') && (
                <div className="rounded-2xl border border-blue-100 bg-blue-50/30 p-6 mb-8">
                  <h3 className="text-lg font-bold text-blue-900 mb-4">Programar Nueva Audiencia</h3>
                  <div className="grid gap-4 md:grid-cols-4 items-end">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Seleccionar Expediente</label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                          type="text"
                          placeholder="Buscar por nombre o número..."
                          value={agendaSearchTerm}
                          onChange={(e) => setAgendaSearchTerm(e.target.value)}
                          className="w-full rounded-t-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                        />
                        <select
                          value={expedienteIdToSchedule}
                          onChange={(e) => setExpedienteIdToSchedule(e.target.value)}
                          className="w-full rounded-b-xl border-x border-b border-slate-200 bg-white px-4 py-2 text-sm focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                          size={5}
                        >
                          <option value="">-- Seleccionar de la lista filtrada --</option>
                          {expedientes
                            .filter(e => !e.fechaAudiencia) // Solo los que no tienen audiencia
                            .filter(e => 
                              e.numeroExpediente.toLowerCase().includes(agendaSearchTerm.toLowerCase()) ||
                              e.nombreCompleto.toLowerCase().includes(agendaSearchTerm.toLowerCase())
                            )
                            .sort((a, b) => b.numeroExpediente.localeCompare(a.numeroExpediente))
                            .map(e => (
                              <option key={e.id} value={e.id}>
                                {e.numeroExpediente} - {e.nombreCompleto}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Fecha</label>
                      <input
                        type="date"
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Hora</label>
                      <select
                        value={selectedTime}
                        onChange={(e) => setSelectedTime(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                      >
                        <option value="08:00">08:00</option>
                        <option value="09:00">09:00</option>
                        <option value="10:00">10:00</option>
                        <option value="11:00">11:00</option>
                      </select>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <div>
                      {saveSuccess && activeTab === 'agenda' && (
                        <motion.p 
                          initial={{ opacity: 0, x: -5 }}
                          animate={{ opacity: 1, x: 0 }}
                          className="text-sm font-bold text-green-600"
                        >
                          ✓ Audiencia programada con éxito
                        </motion.p>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        const exp = expedientes.find(e => String(e.id) === expedienteIdToSchedule);
                        if (exp) handleUpdateAudiencia(exp);
                      }}
                      disabled={!expedienteIdToSchedule || !selectedDate || saving}
                      className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition-all hover:bg-blue-700 disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="animate-spin" size={18} /> : <Calendar size={18} />}
                      Confirmar Audiencia
                    </button>
                  </div>
                </div>
              )}

              <div className="grid gap-6 lg:grid-cols-2">
                {['08:00', '09:00', '10:00', '11:00'].map((hora) => {
                  const expInHora = expedientes.filter(e => e.horaAudiencia === hora);
                  return (
                    <div key={hora} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                      <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-4">
                        <div className="flex items-center gap-2 text-blue-600">
                          <Clock size={20} />
                          <span className="text-lg font-bold">{hora} - {parseInt(hora) + 1}:00</span>
                        </div>
                        <span className="text-xs font-bold text-slate-400 uppercase">Turno Mañana</span>
                      </div>
                      
                      {expInHora.length > 0 ? (
                        <div className="space-y-4">
                          {expInHora.map((exp) => (
                            <div key={exp.id} className="rounded-xl bg-slate-50 p-4 border border-slate-100">
                              <div className="flex justify-between items-start mb-2">
                                <span className="text-xs font-bold text-blue-600">{exp.numeroExpediente}</span>
                                <button 
                                  onClick={() => generatePDF(exp)}
                                  className="text-slate-400 hover:text-slate-900 transition-colors"
                                >
                                  <Printer size={16} />
                                </button>
                              </div>
                              <p className="font-bold text-slate-900">{exp.nombreCompleto}</p>
                              <p className="text-sm text-slate-500">vs. {exp.empresa1}</p>
                              <div className="mt-3 flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase">
                                <Calendar size={12} />
                                {exp.fechaAudiencia}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
                          Sin audiencias programadas
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {activeTab === 'reportes' && (
            <motion.div
              key="reportes"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <h2 className="text-2xl font-bold text-slate-900">Informes y Estadísticas</h2>
              
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="mb-6 text-lg font-bold">Motivos de Reclamo</h3>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                      <PieChart>
                        <Pie
                          data={Object.entries(
                            expedientes.reduce((acc: any, e) => {
                              acc[e.caracteristicas] = (acc[e.caracteristicas] || 0) + 1;
                              return acc;
                            }, {})
                          ).map(([name, value]) => ({ name, value }))}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {expedientes.map((_, index) => (
                            <Cell key={`cell-${index}`} fill={['#2563eb', '#3b82f6', '#60a5fa', '#93c5fd'][index % 4]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h3 className="mb-6 text-lg font-bold">Resumen Cuantitativo</h3>
                  <div className="space-y-4">
                    {Object.entries(stats.states).map(([state, count]: any) => (
                      <div key={state} className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
                        <span className="text-sm font-medium text-slate-600">{state}</span>
                        <span className="text-lg font-bold text-slate-900">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Expediente Detail Modal */}
      <AnimatePresence>
        {selectedExpediente && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex h-full max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl lg:flex-row"
            >
              {/* Left Side: Info */}
              <div className="flex-1 overflow-y-auto p-8">
                <div className="mb-8 flex items-center justify-between">
                  <div>
                    <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-600 uppercase">
                      Expediente {selectedExpediente.numeroExpediente}
                    </span>
                    <h2 className="mt-2 text-3xl font-bold text-slate-900">{selectedExpediente.nombreCompleto}</h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => generateFullPDF(selectedExpediente)}
                      className="flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-slate-700 transition-all hover:bg-slate-200"
                    >
                      <Printer size={18} />
                      Imprimir Expediente
                    </button>
                    <button
                      onClick={() => setSelectedExpediente(null)}
                      className="rounded-full bg-slate-100 p-2 text-slate-500 hover:bg-slate-200"
                    >
                      <X size={24} />
                    </button>
                  </div>
                </div>

                <div className="grid gap-8 sm:grid-cols-2">
                  <div className="space-y-6">
                    <section>
                      <h4 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-400">
                        <User size={16} /> Datos Personales
                      </h4>
                      <div className="space-y-3">
                        <div className="flex items-center gap-3 text-slate-600">
                          <AlertCircle size={18} className="text-slate-400" />
                          <span>Tipo: <span className="font-bold text-blue-600 uppercase">{selectedExpediente.tipo}</span></span>
                        </div>
                        <div className="flex items-center gap-3 text-slate-600">
                          <AlertCircle size={18} className="text-slate-400" />
                          <span>DNI/CUIL: <span className="font-bold text-slate-900">{selectedExpediente.dniCuil}</span></span>
                        </div>
                        <div className="flex items-center gap-3 text-slate-600">
                          <Phone size={18} className="text-slate-400" />
                          <span>{selectedExpediente.telefono}</span>
                        </div>
                        <div className="flex items-center gap-3 text-slate-600">
                          <Mail size={18} className="text-slate-400" />
                          <span>{selectedExpediente.correo}</span>
                        </div>
                        <div className="flex items-center gap-3 text-slate-600">
                          <MapPin size={18} className="text-slate-400" />
                          <span>{selectedExpediente.calle} {selectedExpediente.numeracion}, {selectedExpediente.barrio}</span>
                        </div>
                      </div>
                    </section>

                    <section>
                      <h4 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-400">
                        <Building size={16} /> Empresa Denunciada
                      </h4>
                      <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100">
                        <p className="text-lg font-bold text-slate-900">{selectedExpediente.empresa1}</p>
                        {selectedExpediente.empresa2 && <p className="text-sm text-slate-500">{selectedExpediente.empresa2}</p>}
                      </div>
                    </section>
                  </div>

                  <div className="space-y-6">
                    <section>
                      <h4 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-400">
                        <FileText size={16} /> Resumen del Reclamo
                      </h4>
                      <div className="rounded-2xl bg-blue-50/50 p-4 text-sm leading-relaxed text-slate-700">
                        {selectedExpediente.resumen}
                      </div>
                    </section>

                    <section>
                      <h4 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-400">
                        <CheckCircle size={16} /> Peticiones
                      </h4>
                      <div className="rounded-2xl bg-green-50/50 p-4 text-sm leading-relaxed text-slate-700">
                        {selectedExpediente.peticiones}
                      </div>
                    </section>

                    <section>
                      <h4 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-400">
                        Documentación
                      </h4>
                      <div className="flex gap-4">
                        {selectedExpediente.documentos.map((doc, i) => (
                          <a
                            key={i}
                            href={doc}
                            target="_blank"
                            rel="noreferrer"
                            className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-blue-600 transition-colors hover:bg-blue-600 hover:text-white"
                          >
                            <FileText size={20} />
                          </a>
                        ))}
                      </div>
                    </section>
                  </div>
                </div>
              </div>

              {/* Right Side: Timeline & Actions */}
              <div className="w-full border-l border-slate-100 bg-slate-50 p-8 lg:w-96 overflow-y-auto">
                <h3 className="mb-6 text-xl font-bold text-slate-900">Línea de Tiempo</h3>
                
                <div className="mb-8 space-y-6">
                  {selectedExpediente.movimientos.slice(-4).map((mov, i) => {
                    const realIndex = selectedExpediente.movimientos.length - selectedExpediente.movimientos.slice(-4).length + i;
                    return (
                      <div key={realIndex} className="relative pl-6 group">
                        {i !== selectedExpediente.movimientos.slice(-4).length - 1 && (
                          <div className="absolute left-[7px] top-4 h-full w-0.5 bg-slate-200" />
                        )}
                        <div className="absolute left-0 top-1.5 h-4 w-4 rounded-full border-2 border-white bg-blue-600 shadow-sm" />
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            {editingMovIndex === realIndex ? (
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={editMovValue}
                                  onChange={(e) => setEditMovValue(e.target.value)}
                                  className="w-full rounded border border-slate-200 p-1 text-sm"
                                />
                                <button onClick={() => handleSaveEditMovimiento(realIndex)} className="text-green-600">
                                  <Check size={16} />
                                </button>
                                <button onClick={() => setEditingMovIndex(null)} className="text-slate-400">
                                  <X size={16} />
                                </button>
                              </div>
                            ) : (
                              <p className="text-sm font-bold text-slate-900">
                                {typeof mov.estado === 'string' && mov.estado.startsWith('[') 
                                  ? 'Error de Formato' 
                                  : mov.estado}
                              </p>
                            )}
                            <p className="text-[10px] font-medium text-slate-400 uppercase">
                              {formatDate(mov.fecha)} • Por {mov.usuario}
                            </p>
                            {mov.observaciones && (
                              <p className="mt-1 text-xs text-slate-500 italic">{mov.observaciones}</p>
                            )}
                          </div>
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {confirmingDeleteIndex === realIndex ? (
                              <div className="flex items-center gap-1 bg-red-50 px-2 py-1 rounded-lg">
                                <span className="text-[10px] font-bold text-red-600">¿Borrar?</span>
                                <button onClick={() => {
                                  handleDeleteMovimiento(realIndex);
                                  setConfirmingDeleteIndex(null);
                                }} className="text-red-600">
                                  <Check size={14} />
                                </button>
                                <button onClick={() => setConfirmingDeleteIndex(null)} className="text-slate-400">
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <>
                                <button 
                                  onClick={() => {
                                    setEditingMovIndex(realIndex);
                                    setEditMovValue(mov.estado);
                                  }}
                                  className="text-slate-400 hover:text-blue-600"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button 
                                  onClick={() => setConfirmingDeleteIndex(realIndex)}
                                  className="text-slate-400 hover:text-red-600"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-4 rounded-2xl bg-white p-6 shadow-sm">
                  <h4 className="text-sm font-bold text-slate-900">Actualizar Estado</h4>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                  >
                    <option value="">Seleccionar estado...</option>
                    {ESTADOS_COMUNES.map(s => <option key={s} value={s}>{s}</option>)}
                    <option value="Otro">Otro (Manual)</option>
                  </select>

                  {newStatus === 'Otro' && (
                    <input
                      type="text"
                      placeholder="Escribir estado..."
                      value={customStatus}
                      onChange={(e) => setCustomStatus(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                    />
                  )}

                  <input
                    type="datetime-local"
                    value={statusDate}
                    onChange={(e) => setStatusDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                  />

                  <button
                    onClick={handleUpdateStatus}
                    disabled={saving}
                    className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition-all hover:bg-blue-700 active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="animate-spin" size={18} />
                        Guardando...
                      </>
                    ) : (
                      'Registrar Movimiento'
                    )}
                  </button>

                  {saveSuccess && (
                    <motion.p 
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-center text-xs font-bold text-green-600"
                    >
                      ✓ ¡Cargado correctamente!
                    </motion.p>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
