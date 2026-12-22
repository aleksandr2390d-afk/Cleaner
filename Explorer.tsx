import { useMemo, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChartPie,
  FileBox,
  File,
  Folder,
  FolderOpen,
  Search,
  X,
  CornerLeftUp,
  type LucideIcon,
} from 'lucide-react'
import type { ScanResult } from '../../shared/model'
import { category, nameOf, parentOf, types } from '../files'
import { useApp } from '../state'
import { Empty, FolderSummary, Threshold } from '../components/common'
import type { Key } from '../i18n/messages'

function SearchBox({
  value,
  change,
  label,
  icon: Icon = Search,
}: {
  value: string
  change: (v: string) => void
  label: Key
  icon?: LucideIcon
}) {
  const { t } = useApp()
  return (
    <label className="search">
      <Icon />
      <input
        value={value}
        placeholder={t(label)}
        aria-label={t(label)}
        onChange={(event) => change(event.target.value)}
      />
      {value && (
        <button aria-label={t('resetSearch')} onClick={() => change('')}>
          <X />
        </button>
      )}
    </label>
  )
}

export function Reveal({ path }: { path: string }) {
  const { t, reveal } = useApp()
  return (
    <button
      className="icon-btn"
      title={t('reveal')}
      aria-label={t('reveal')}
      onClick={() => reveal(path)}
    >
      <FolderOpen />
    </button>
  )
}

export function Incremental<T>({ items, render }: { items: T[]; render: (item: T) => ReactNode }) {
  const { t } = useApp()
  const [limit, more] = useState(60)
  return (
    <>
      {items.slice(0, limit).map(render)}
      {items.length > limit && (
        <button className="showMore" onClick={() => more(limit + 60)}>
          {t('showMore')} ({items.length - limit})
        </button>
      )}
    </>
  )
}

function Browser({ data, large }: { data: ScanResult; large: boolean }) {
  const { t, fmt, prefs } = useApp()
  const [query, search] = useState('')
  const [directory, filter] = useState('')
  const [type, select] = useState('all')
  const [folder, enter] = useState(data.root)
  const [desc, order] = useState(true)
  const needle = query.trim().toLowerCase()
  const path = directory.trim().toLowerCase()
  const min = prefs.minSizeMB * 1048576
  const rows = useMemo(
    () =>
      data.items
        .filter((item) => {
          if (large) {
            if (item.kind === 'folder' || item.size < min) return false
            if (type !== 'all' && category(item.path) !== type) return false
            if (path && !parentOf(item.path).toLowerCase().includes(path)) return false
          } else if (!needle && parentOf(item.path) !== folder) return false
          return !needle || nameOf(item.path).toLowerCase().includes(needle)
        })
        .sort((a, b) => (desc ? b.size - a.size : a.size - b.size)),
    [data, large, folder, needle, desc, type, path, min],
  )
  const base =
    large || needle
      ? data.bytes
      : folder === data.root
        ? data.bytes
        : data.items.find((i) => i.path === folder)?.size || 0
  const Arrow = desc ? ArrowDown : ArrowUp
  const visit = (target: string) => {
    enter(target)
    search('')
  }
  return (
    <>
      <div className="toolbar">
        {!large && (
          <div className="crumb">
            <button
              className="icon-btn"
              aria-label={t('parent')}
              title={t('parent')}
              disabled={folder === data.root}
              onClick={() => visit(parentOf(folder))}
            >
              <CornerLeftUp />
            </button>
            <span className="truncate" title={folder}>
              {folder === data.root ? data.root : nameOf(folder)}
            </span>
          </div>
        )}
        <SearchBox value={query} change={search} label={large ? 'search' : 'searchDirs'} />
        {large && (
          <>
            <SearchBox label="directory" icon={Folder} value={directory} change={filter} />
            <label className="selectBox">
              <select value={type} aria-label={t('type')} onChange={(e) => select(e.target.value)}>
                <option value="all">{t('all')}</option>
                {types.map((k) => (
                  <option key={k} value={k}>
                    {t(k)}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
          </>
        )}
      </div>
      {!rows.length ? (
        <Empty title="nothing" body="adjust" />
      ) : (
        <div className="panel dataTable">
          <div className="fileRow tableHead">
            <span>
              {t('name')} · {fmt.num(rows.length)}
            </span>
            <button onClick={() => order(!desc)} title={t('order')}>
              {t('size')}
              <Arrow size={14} />
            </button>
            <span>{t('modified')}</span>
          </div>
          <Incremental
            items={rows}
            key={[folder, needle, type, path, min].join('/')}
            render={(item) => {
              const isFolder = item.kind === 'folder'
              const Icon = isFolder ? Folder : File
              return (
                <div key={item.path} className="fileRow">
                  <div className="fileName">
                    <Icon className={isFolder ? 'accent' : ''} />
                    <div className="min-w-0" title={item.path}>
                      {isFolder ? (
                        <button className="truncate" onClick={() => visit(item.path)}>
                          {nameOf(item.path)}
                        </button>
                      ) : (
                        <div className="truncate">{nameOf(item.path)}</div>
                      )}
                      {(large || needle) && <small className="truncate">{parentOf(item.path)}</small>}
                    </div>
                  </div>
                  <div className="size">
                    {fmt.bytes(item.size)}
                    <div className="bar">
                      <i style={{ width: (base ? (100 * item.size) / base : 0) + '%' }} />
                    </div>
                  </div>
                  <time>{fmt.stamp(item.modified)}</time>
                  <Reveal path={item.path} />
                </div>
              )
            }}
          />
        </div>
      )}
    </>
  )
}
export function Analyzer() {
  const { t, result } = useApp()
  return (
    <>
      <p className="intro">{t('analyzerIntro')}</p>
      <FolderSummary />
      {result ? (
        <Browser data={result} key={result.finishedAt} large={false} />
      ) : (
        <Empty icon={ChartPie} title="analyzerStart" body="analyzerBody" scan />
      )}
    </>
  )
}
export function Large() {
  const { t, result } = useApp()
  return (
    <>
      <p className="intro">{t('largeIntro')}</p>
      <div className="optionLine">
        <span>{t('threshold')}</span>
        <Threshold />
      </div>
      <FolderSummary />
      {result ? (
        <Browser data={result} key={result.finishedAt} large />
      ) : (
        <Empty icon={FileBox} title="largeStart" body="largeBody" scan />
      )}
    </>
  )
}
