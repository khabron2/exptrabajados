import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Send, Upload, CheckCircle2, AlertCircle, Loader2, FileText, PlusCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import { GAS_URL } from '../services/gasService';

const PRODUCT_TYPES = ['Producto', 'Servicio'] as const;

const CARACTERISTICAS = {
  Producto: [
    'Electrodomésticos',
    'Electrónica y Computación',
    'Indumentaria y Calzado',
    'Muebles y Hogar',
    'Automotores y Repuestos',
    'Alimentos y Bebidas',
    'Otros Productos'
  ],
  Servicio: [
    'Servicios Públicos (Luz, Agua, Gas)',
    'Telefonía e Internet',
    'Bancos y Seguros',
    'Salud y Prepagas',
    'Transporte y Turismo',
    'Educación',
    'Otros Servicios'
  ]
};

export default function PublicForm() {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [formData, setFormData] = useState({
    nombreCompleto: '',
    dniCuil: '',
    telefono: '',
    correo: '',
    barrio: '',
    calle: '',
    numeracion: '',
    entreCalle1: '',
    entreCalle2: '',
    tipo: 'Producto' as 'Producto' | 'Servicio',
    caracteristicas: '',
    empresa1: '',
    empresa2: '',
    empresa3: '',
    empresa4: '',
    numEmpresas: 1,
    resumen: '',
    peticiones: ''
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles(Array.from(e.target.files).slice(0, 2));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      // Convert files to Base64
      const base64Files = await Promise.all(
        files.map(file => new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve({
            name: file.name,
            type: file.type,
            base64: (reader.result as string).split(',')[1]
          });
          reader.readAsDataURL(file);
        }))
      );

      const payload = {
        action: 'guardarReclamo',
        data: {
          ...formData,
          fecha: new Date().toISOString().split('T')[0],
          estado: 'Iniciado',
          movimientos: JSON.stringify([{
            estado: 'Iniciado',
            fecha: new Date().toISOString().split('T')[0],
            usuario: 'Sistema'
          }])
        },
        archivos: base64Files
      };

      const attemptSubmit = async (retries = 2) => {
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

          setSuccess(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (error) {
          console.error('Error submitting to GAS:', error);
          if (retries > 0) {
            console.log(`Reintentando envío... (${retries} intentos restantes)`);
            setTimeout(() => attemptSubmit(retries - 1), 1500);
          } else {
            setError('Hubo un problema al enviar el reclamo. Por favor verifica tu conexión e intenta de nuevo.');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setLoading(false);
          }
        }
      };

      await attemptSubmit();
    } catch (error) {
      console.error('Outer error in handleSubmit:', error);
      setError('Error inesperado al procesar el formulario.');
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-green-100 text-green-600">
          <CheckCircle2 size={48} />
        </div>
        <h2 className="text-3xl font-bold text-slate-900">¡Reclamo Enviado con Éxito!</h2>
        <p className="mt-4 max-w-md text-lg text-slate-600">
          Tu reclamo ha sido registrado correctamente. Un representante se pondrá en contacto contigo a la brevedad.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="mt-8 rounded-xl bg-blue-600 px-8 py-3 font-bold text-white shadow-lg shadow-blue-600/20 transition-all hover:bg-blue-700"
        >
          Enviar otro reclamo
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-10 text-center">
        <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Ventanilla de Reclamos
        </h2>
        <p className="mt-4 text-lg text-slate-600">
          Completa el formulario para iniciar tu trámite de defensa del consumidor.
        </p>
      </div>

      {error && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex items-center gap-3 rounded-2xl bg-red-50 p-4 text-sm font-bold text-red-600 border border-red-100"
        >
          <AlertCircle size={20} />
          {error}
        </motion.div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Datos Personales */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Datos del Denunciante</h3>
          </div>
          <div className="grid gap-6 p-6 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-slate-700">Nombre Completo</label>
              <input
                type="text"
                required
                value={formData.nombreCompleto}
                onChange={e => setFormData({ ...formData, nombreCompleto: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700">DNI / CUIL</label>
              <input
                type="text"
                required
                value={formData.dniCuil}
                onChange={e => setFormData({ ...formData, dniCuil: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700">Teléfono de Contacto</label>
              <input
                type="tel"
                required
                value={formData.telefono}
                onChange={e => setFormData({ ...formData, telefono: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-slate-700">Correo Electrónico</label>
              <input
                type="email"
                required
                value={formData.correo}
                onChange={e => setFormData({ ...formData, correo: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
          </div>
        </section>

        {/* Domicilio */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Domicilio</h3>
          </div>
          <div className="grid gap-6 p-6 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-semibold text-slate-700">Barrio</label>
              <input
                type="text"
                required
                value={formData.barrio}
                onChange={e => setFormData({ ...formData, barrio: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-slate-700">Calle</label>
              <input
                type="text"
                required
                value={formData.calle}
                onChange={e => setFormData({ ...formData, calle: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700">Numeración / Lote</label>
              <input
                type="text"
                required
                value={formData.numeracion}
                onChange={e => setFormData({ ...formData, numeracion: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700">Entre Calle 1</label>
              <input
                type="text"
                value={formData.entreCalle1}
                onChange={e => setFormData({ ...formData, entreCalle1: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700">Entre Calle 2</label>
              <input
                type="text"
                value={formData.entreCalle2}
                onChange={e => setFormData({ ...formData, entreCalle2: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
          </div>
        </section>

        {/* Detalles del Reclamo */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Detalles del Reclamo</h3>
          </div>
          <div className="grid gap-6 p-6 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-semibold text-slate-700">Tipo</label>
              <select
                value={formData.tipo}
                onChange={e => setFormData({ ...formData, tipo: e.target.value as any, caracteristicas: '' })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              >
                {PRODUCT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700">Características</label>
              <select
                required
                value={formData.caracteristicas}
                onChange={e => setFormData({ ...formData, caracteristicas: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              >
                <option value="">Seleccionar...</option>
                {CARACTERISTICAS[formData.tipo].map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <label className="block text-sm font-semibold text-slate-700">Empresas Denunciadas</label>
                {formData.numEmpresas < 4 && (
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, numEmpresas: formData.numEmpresas + 1 })}
                    className="flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700"
                  >
                    <PlusCircle size={14} />
                    Agregar Empresa
                  </button>
                )}
              </div>
              
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Empresa 1</label>
                  <input
                    type="text"
                    required
                    value={formData.empresa1}
                    onChange={e => setFormData({ ...formData, empresa1: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>
                {formData.numEmpresas >= 2 && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Empresa 2</label>
                    <input
                      type="text"
                      value={formData.empresa2}
                      onChange={e => setFormData({ ...formData, empresa2: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
                    />
                  </motion.div>
                )}
                {formData.numEmpresas >= 3 && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Empresa 3</label>
                    <input
                      type="text"
                      value={formData.empresa3}
                      onChange={e => setFormData({ ...formData, empresa3: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
                    />
                  </motion.div>
                )}
                {formData.numEmpresas >= 4 && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Empresa 4</label>
                    <input
                      type="text"
                      value={formData.empresa4}
                      onChange={e => setFormData({ ...formData, empresa4: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
                    />
                  </motion.div>
                )}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-slate-700">Resumen del Reclamo</label>
              <textarea
                required
                rows={4}
                value={formData.resumen}
                onChange={e => setFormData({ ...formData, resumen: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
                placeholder="Describe brevemente lo sucedido..."
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-slate-700">Peticiones</label>
              <textarea
                required
                rows={3}
                value={formData.peticiones}
                onChange={e => setFormData({ ...formData, peticiones: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
                placeholder="¿Qué solución esperas?"
              />
            </div>
          </div>
        </section>

        {/* Documentación */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Documentación (Facturas, Contratos, etc.)</h3>
          </div>
          <div className="p-6">
            <div className="relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-8 transition-colors hover:border-blue-400">
              <Upload className="mb-4 text-slate-400" size={40} />
              <p className="text-sm font-medium text-slate-600">
                Haz clic para subir o arrastra tus archivos (Máximo 2)
              </p>
              <input
                type="file"
                multiple
                accept="image/*,.pdf"
                onChange={handleFileChange}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              {files.length > 0 && (
                <div className="mt-4 w-full space-y-2">
                  {files.map((file, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-lg bg-white p-2 text-xs font-medium text-slate-600 shadow-sm">
                      <FileText size={14} className="text-blue-500" />
                      {file.name}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-4 text-lg font-bold text-white shadow-xl shadow-blue-600/20 transition-all hover:bg-blue-700 hover:shadow-blue-600/30 active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="animate-spin" size={24} />
          ) : (
            <>
              <Send size={20} />
              Enviar Reclamo
            </>
          )}
        </button>
      </form>
    </div>
  );
}
